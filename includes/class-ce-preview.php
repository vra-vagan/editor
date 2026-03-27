<?php

if (!defined('ABSPATH'))
    exit;

class CE_Preview
{
    public function __construct() {}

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
