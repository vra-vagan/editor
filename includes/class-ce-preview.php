<?php

if (!defined('ABSPATH'))
    exit;

class CE_Preview
{
    private string $original_template = '';

    public function __construct()
    {
        add_action('pre_get_posts', [$this, 'allowDraftPreview']);
        add_action('template_redirect', [$this, 'maybeInterceptPreview']);
    }

    public function allowDraftPreview(\WP_Query $query): void
    {
        if (!$query->is_main_query())
            return;
        if (empty($_GET['ce_preview']))
            return;

        $query->set('post_status', ['publish', 'draft', 'pending', 'future', 'private']);
    }

    public function maybeInterceptPreview(): void
    {
        if (!isset($_GET['ce_preview']))
            return;

        $post_id = !empty($_GET['ce_post_id']) ? intval($_GET['ce_post_id']) : get_the_ID();
        if (!$post_id)
            return;

        if (empty($_GET['nonce']) || !wp_verify_nonce($_GET['nonce'], 'ce_preview_' . $post_id))
            wp_die('Forbidden', 403);

        if (!current_user_can('edit_post', $post_id))
            wp_die('Forbidden', 403);

        if (!empty($_GET['ce_template'])) {
            $tpl_slug = sanitize_file_name($_GET['ce_template']);
            update_post_meta($post_id, '_wp_page_template', $tpl_slug);
        }

        if (!defined('CE_EDITOR_PREVIEW'))
            define('CE_EDITOR_PREVIEW', true);

        global $wp_query;
        if ($wp_query->is_404) {
            $wp_query->is_404 = false;
            status_header(200);
        }

        add_filter('template_include', [$this, 'interceptTemplate'], 999);
    }

    public function interceptTemplate(string $template): string
    {
        $this->original_template = $template;
        return CE_PATH . 'includes/preview-renderer.php';
    }

    public function getOriginalTemplate(): string
    {
        return $this->original_template;
    }

    public function buildFieldsScript(): string
    {
        $post_id = get_the_ID();
        if (!$post_id)
            return '';

        $fields_raw = get_post_meta($post_id, '_ce_fields', true);
        $fields = $fields_raw ? json_decode($fields_raw, true) : [];
        if (!is_array($fields))
            $fields = [];

        $json = wp_json_encode(
            !empty($fields) ? (object) $fields : new \stdClass(),
            JSON_UNESCAPED_UNICODE
        );

        return '<script>window.CE_INITIAL_FIELDS = ' . $json . ';</script>';
    }

    public function buildEditorAssets(): string
    {
        $out = '';

        $scripts = [
            'assets/editor/iframe-utils.js',
            'assets/editor/iframe-fields.js',
            'assets/editor/iframe-repeater.js',
            'assets/editor/iframe-relative.js',
            'assets/editor/iframe-form.js',
            'assets/editor/iframe.js',
            'assets/editor.js',
        ];

        foreach ($scripts as $script) {
            $out .= '<script src="' . esc_url(CE_URL . $script . '?v=' . CE_VERSION) . '"></script>';
        }

        return $out;
    }
}
