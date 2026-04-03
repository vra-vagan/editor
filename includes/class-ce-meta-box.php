<?php

if (!defined('ABSPATH'))
    exit;

class CE_Meta_Box
{
    private array $targets = [];

    public function __construct()
    {
        add_action('add_meta_boxes', [$this, 'register']);
        add_action('admin_enqueue_scripts', [$this, 'enqueueAssets']);
        add_action('save_post', [$this, 'saveFields'], 10, 2);
        add_action('post_submitbox_misc_actions', [$this, 'renderPublishActions']);
    }

    private function getTargetPostTypes(): array
    {
        if ($this->targets)
            return $this->targets;

        $targets = ['page'];
        foreach (get_option('cifrium_post_types', []) as $cpt) {
            if (!empty($cpt['visual_editor']) && !empty($cpt['enabled'])) {
                $targets[] = sanitize_key($cpt['slug']);
            }
        }

        $this->targets = $targets;
        return $this->targets;
    }

    public function renderPublishActions($post)
    {
        if (!in_array($post->post_type, $this->getTargetPostTypes()))
            return;

        $delete_url = get_delete_post_link($post->ID);

        echo '<div id="ce-major-publishing-actions">
            <div id="ce-delete-action">';

        if ($delete_url) {
            echo '<a class="submitdelete deletion" href="' . esc_url($delete_url) . '">' . __('Удалить') . '</a>';
        }

        echo '</div>
            <div id="ce-publishing-action">
                <button type="button" id="ce-save-btn" class="button button-primary button-large">Сохранить</button>
            </div>
            <div class="clear"></div>
        </div>';
    }

    public function saveFields($post_id, $post)
    {
        if (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE)
            return;
        if ($post->post_type === 'revision')
            return;

        if (empty($_POST['_ce_nonce']) || !wp_verify_nonce($_POST['_ce_nonce'], 'ce_save_post_fields'))
            return;

        if (!current_user_can('edit_post', $post_id))
            return;

        if (empty(trim($_POST['post_title'] ?? ''))) {
            wp_die(__('Ошибка: название записи не может быть пустым.'), '', ['back_link' => true]);
        }

        $fields_raw = $_POST['_ce_fields_input'] ?? null;
        if ($fields_raw === null)
            return;

        $fields = json_decode(wp_unslash($fields_raw), true);
        if (!is_array($fields))
            return;

        update_post_meta($post_id, '_ce_fields', wp_json_encode(
            !empty($fields) ? (object) $fields : new \stdClass(),
            JSON_UNESCAPED_UNICODE
        ));
    }

    public function register()
    {
        $screen = get_current_screen();
        if (!$screen || $screen->base !== 'post')
            return;

        add_meta_box(
            'cifrium-editor',
            'Цифриум редактор',
            [$this, 'render'],
            $this->getTargetPostTypes(),
            'normal',
            'high'
        );
    }

    public static function checkVisualEditor($post, ?string $tpl_slug = null): bool
    {
        if ($post->post_type === 'page') {
            $template = $tpl_slug ?? get_page_template_slug($post->ID);
            return !empty($template) && $template !== 'default';
        }
        foreach (get_option('cifrium_post_types', []) as $cpt) {
            if (sanitize_key($cpt['slug']) === $post->post_type) {
                return !empty($cpt['visual_editor']);
            }
        }
        return false;
    }

    public function render($post)
    {
        $fields_raw = get_post_meta($post->ID, '_ce_fields', true);

        $fields_decoded = $fields_raw ? json_decode($fields_raw, true) : [];
        $fields_json = (!empty($fields_decoded) && is_array($fields_decoded))
            ? wp_json_encode((object) $fields_decoded, JSON_UNESCAPED_UNICODE)
            : '{}';
        $nonce = wp_create_nonce('ce_nonce');
        $has_visual_editor = self::checkVisualEditor($post);
        $preview_nonce = wp_create_nonce('ce_preview_' . $post->ID);

        wp_nonce_field('ce_save_post_fields', '_ce_nonce');
        echo '<input type="hidden" name="_ce_fields_input" id="_ce_fields_input" value="' . esc_attr($fields_json) . '">';

        echo '<div id="ce-editor-root"
            data-post-id="' . esc_attr($post->ID) . '"
            data-nonce="' . esc_attr($nonce) . '"
            data-ajax-url="' . esc_attr(admin_url('admin-ajax.php')) . '"
            data-fields=\'' . esc_attr($fields_json) . '\'
            data-has-template="' . esc_attr($has_visual_editor ? '1' : '0') . '"
            data-preview-nonce="' . esc_attr($preview_nonce) . '"
        >';

        echo '<div id="ce-canvas-wrapper">
            <div id="ce-loading">Загрузка шаблона...</div>
            <iframe id="ce-iframe" frameborder="0" scrolling="no"></iframe>
        </div>';

        echo '</div>';
    }

    public function enqueueAssets($hook)
    {
        if (!in_array($hook, ['post.php', 'post-new.php']))
            return;

        $screen = get_current_screen();
        if (!$screen)
            return;

        if (!in_array($screen->post_type, $this->getTargetPostTypes()))
            return;

        wp_enqueue_media();
        wp_enqueue_style('wp-color-picker');
        wp_enqueue_script('wp-color-picker');

        wp_enqueue_style(
            'ce-editor',
            CE_URL . 'assets/editor.css',
            [],
            CE_VERSION
        );

        wp_add_inline_style('ce-editor', '#major-publishing-actions { display: none !important; }');

        $modules = [
            'ce-iframe-utils' => 'assets/editor/iframe-utils.js',
            'ce-iframe-fields' => 'assets/editor/iframe-fields.js',
            'ce-iframe-repeater' => 'assets/editor/iframe-repeater.js',
            'ce-iframe-relative' => 'assets/editor/iframe-relative.js',
            'ce-iframe' => 'assets/editor/iframe.js',
            'ce-parent-relative-modal' => 'assets/editor/parent-relative-modal.js',
            'ce-parent' => 'assets/editor/parent.js',
        ];

        $prev = [];
        foreach ($modules as $handle => $path) {
            wp_enqueue_script($handle, CE_URL . $path, $prev, CE_VERSION, true);
            $prev[] = $handle;
        }

        wp_enqueue_script('ce-editor', CE_URL . 'assets/editor.js', $prev, CE_VERSION, true);
    }
}
