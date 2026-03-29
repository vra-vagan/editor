<?php

if (!defined('ABSPATH'))
    exit;

class CE_Ajax
{
    public function __construct()
    {
        add_action('wp_ajax_ce_get_post_type', [$this, 'getPostType']);
        add_action('wp_ajax_ce_get_relative_data', [$this, 'getRelativeData']);
        add_action('wp_ajax_ce_get_forms', [$this, 'getForms']);
        add_action('wp_ajax_ce_render_form', [$this, 'renderForm']);
        add_action('wp_ajax_ce_preview', [$this, 'renderPreview']);
    }

    public function getForms()
    {
        check_ajax_referer('ce_nonce', 'nonce');
        if (!current_user_can('edit_posts'))
            wp_send_json_error('Forbidden', 403);

        $forms = [];

        if (function_exists('wpcf7_get_tag') || post_type_exists('wpcf7_contact_form')) {
            $cf7_forms = get_posts([
                'post_type' => 'wpcf7_contact_form',
                'post_status' => 'publish',
                'posts_per_page' => -1,
                'orderby' => 'title',
                'order' => 'ASC',
            ]);
            foreach ($cf7_forms as $form) {
                $forms[] = [
                    'id' => $form->ID,
                    'shortcode' => "[contact-form-7 id='{$form->ID}']",
                    'title' => $form->post_title,
                ];
            }
        }

        wp_send_json_success($forms);
    }

    public function renderForm()
    {
        check_ajax_referer('ce_nonce', 'nonce');
        if (!current_user_can('edit_posts'))
            wp_send_json_error('Forbidden', 403);

        $form_id = intval($_GET['form_id'] ?? 0);
        if (!$form_id)
            wp_send_json_error('Missing form_id');

        $post = get_post($form_id);
        if (!$post || $post->post_type !== 'wpcf7_contact_form' || $post->post_status !== 'publish')
            wp_send_json_error('Form not found');

        $shortcode = "[contact-form-7 id='{$form_id}']";
        wp_send_json_success(do_shortcode($shortcode));
    }

    public function getRelativeData()
    {
        check_ajax_referer('ce_nonce', 'nonce');
        if (!current_user_can('edit_posts'))
            wp_send_json_error('Forbidden', 403);

        $ids = array_map('intval', (array) ($_GET['ids'] ?? []));
        $ids = array_filter($ids);
        if (empty($ids))
            wp_send_json_success([]);

        $result = [];
        foreach ($ids as $post_id) {
            $raw = get_post_meta($post_id, '_ce_fields', true);
            $all = $raw ? json_decode($raw, true) : [];
            $data = is_array($all['_relative'] ?? null) ? $all['_relative'] : [];
            $data['_title'] = get_the_title($post_id);
            $result[$post_id] = $data;
        }

        wp_send_json_success($result);
    }

    public function getPostType()
    {
        check_ajax_referer('ce_nonce', 'nonce');

        if (!current_user_can('edit_posts'))
            wp_send_json_error('Forbidden', 403);

        $post_type = sanitize_key($_GET['post_type'] ?? '');
        if (!$post_type)
            wp_send_json_error('Missing post_type', 400);

        $per_page = 50;
        $page = max(1, intval($_GET['page'] ?? 1));

        $query_args = [
            'post_type' => $post_type,
            'post_status' => ['publish', 'draft'],
            'posts_per_page' => $per_page,
            'paged' => $page,
            'orderby' => 'date',
            'order' => 'DESC',
        ];

        $query = new WP_Query($query_args);
        $items = [];

        foreach ($query->posts as $post) {
            $title = get_the_title($post->ID);
            if (!$title)
                $title = '#' . $post->ID . ' (' . $post->post_name . ')';
            $items[] = [
                'id' => $post->ID,
                'title' => $title,
                'thumb' => get_the_post_thumbnail_url($post->ID, 'thumbnail') ?: '',
            ];
        }

        wp_send_json_success([
            'items' => $items,
            'has_more' => $page < $query->max_num_pages,
        ]);
    }

    public function renderPreview()
    {
        $post_id = intval($_GET['post_id'] ?? 0);
        if (!$post_id)
            wp_die('Missing post_id', 400);

        if (empty($_GET['nonce']) || !wp_verify_nonce($_GET['nonce'], 'ce_preview_' . $post_id))
            wp_die('Forbidden', 403);

        if (!current_user_can('edit_post', $post_id))
            wp_die('Forbidden', 403);

        $post = get_post($post_id);
        if (!$post)
            wp_die('Post not found', 404);

        if (!empty($_GET['ce_template'])) {
            $tpl_slug = sanitize_file_name($_GET['ce_template']);
        } else {
            $tpl_slug = get_post_meta($post_id, '_wp_page_template', true) ?: null;
        }

        global $wp_query, $wp_the_query;
        $wp_query = new WP_Query(['p' => $post_id, 'post_type' => $post->post_type, 'post_status' => 'any']);
        $wp_the_query = $wp_query;
        $wp_query->the_post();

        if (!$tpl_slug || $tpl_slug === 'default') {
            $candidates = [
                'single-' . $post->post_type . '.php',
                'single.php',
                'index.php',
            ];
            $tpl_slug = null;
            foreach ($candidates as $candidate) {
                $path = get_theme_file_path($candidate);
                if ($path && file_exists($path)) {
                    $tpl_slug = $candidate;
                    break;
                }
            }
        }

        if (!$tpl_slug)
            wp_die('Template not found', 400);

        $template_path = get_theme_file_path($tpl_slug);
        if (!$template_path || !file_exists($template_path))
            wp_die('Template file not found: ' . esc_html($tpl_slug), 404);

        if (!defined('CE_EDITOR_PREVIEW'))
            define('CE_EDITOR_PREVIEW', true);

        global $ce_preview_instance;
        $fields_script = $ce_preview_instance->buildFieldsScript();
        $editor_assets = $ce_preview_instance->buildEditorAssets();

        do_action('wp_enqueue_scripts');

        global $wp_scripts;
        if ($wp_scripts instanceof WP_Scripts)
            $wp_scripts->queue = [];

        header('Content-Type: text/html; charset=UTF-8');
        echo '<!DOCTYPE html>';
        echo '<html ' . get_language_attributes() . '>';
        echo '<head>';
        echo '<meta charset="UTF-8">';
        echo '<meta name="viewport" content="width=device-width, initial-scale=1">';
        wp_print_styles();
        echo '<link rel="stylesheet" href="' . esc_url(CE_URL . 'assets/editor-iframe.css?v=' . CE_VERSION) . '">';
        echo '</head>';
        echo '<body>';
        load_template($template_path, false);
        echo $fields_script . "\n";
        echo $editor_assets . "\n";
        echo '</body></html>';
        exit;
    }
}
