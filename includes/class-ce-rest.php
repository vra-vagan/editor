<?php

if (!defined('ABSPATH'))
    exit;

class CE_Rest
{
    public function __construct()
    {
        add_action('rest_api_init', [$this, 'registerRoutes']);
    }

    public function registerRoutes(): void
    {
        register_rest_route('ce/v1', '/fields/(?P<id>\d+)', [
            'methods' => 'POST',
            'callback' => [$this, 'saveFields'],
            'permission_callback' => [$this, 'checkPermission'],
            'args' => [
                'id' => [
                    'validate_callback' => function ($param) {
                        return is_numeric($param);
                    },
                ],
                'fields' => [
                    'required' => true,
                    'type' => 'object',
                ],
            ],
        ]);
    }

    public function checkPermission(WP_REST_Request $request): bool
    {
        $post_id = (int) $request->get_param('id');
        return current_user_can('edit_post', $post_id);
    }

    public function saveFields(WP_REST_Request $request): WP_REST_Response
    {
        $post_id = (int) $request->get_param('id');
        $fields = $request->get_param('fields');

        if (!is_array($fields)) {
            return new WP_REST_Response(['success' => false, 'message' => 'Invalid fields'], 400);
        }

        $post = get_post($post_id);
        if (!$post) {
            return new WP_REST_Response(['success' => false, 'message' => 'Post not found'], 404);
        }

        $to_save = !empty($fields) ? (object) $fields : new \stdClass();
        update_post_meta($post_id, '_ce_fields', wp_json_encode($to_save, JSON_UNESCAPED_UNICODE));

        return new WP_REST_Response(['success' => true, 'post_id' => $post_id], 200);
    }
}
