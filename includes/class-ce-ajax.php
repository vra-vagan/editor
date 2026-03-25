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

        if (!current_user_can('edit_posts')) {
            wp_send_json_error('Forbidden', 403);
        }

        $post_type = sanitize_key($_GET['post_type'] ?? '');
        if (!$post_type)
            wp_send_json_error('Missing post_type', 400);

        $search = sanitize_text_field($_GET['search'] ?? '');

        $query_args = [
            'post_type' => $post_type,
            'post_status' => ['publish', 'draft'],
            'posts_per_page' => 50,
            'orderby' => 'title',
            'order' => 'ASC',
        ];

        if ($search) {
            $query_args['s'] = $search;
        }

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

        wp_send_json_success($items);
    }
}
