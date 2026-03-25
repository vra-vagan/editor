<?php

if (!defined('ABSPATH'))
    exit;

function ce_get_fields($post_id)
{
    $raw = get_post_meta($post_id, '_ce_fields', true);
    if (!$raw)
        return [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}

function ce_field($key, $default = '')
{
    global $post;
    if (!isset($post->ID))
        return $default;
    $data = ce_get_fields($post->ID);

    if (isset($data[$key])) {
        $entry = $data[$key];
        if (!empty($entry['_deleted']))
            return '';
        return $entry['value'] ?? $default;
    }

    return $default;
}

function ce_field_image($key, $default_url = '')
{
    $value = ce_field($key, '');
    if (!$value)
        return $default_url;
    return esc_url($value);
}

function ce_field_link($key, $default_text = '', $default_href = '#', $default_target = '')
{
    global $post;
    $fallback = ['text' => $default_text, 'href' => $default_href, 'target' => $default_target];
    if (!isset($post->ID))
        return $fallback;
    $data = ce_get_fields($post->ID);
    $entry = $data[$key] ?? null;
    if (!$entry || !empty($entry['_deleted']))
        return $fallback;
    $val = $entry['value'] ?? null;
    $parsed = is_array($val) ? $val : (is_string($val) ? json_decode($val, true) : null);
    if (!$parsed)
        return $fallback;
    return [
        'text' => $parsed['text'] ?? $default_text,
        'href' => $parsed['href'] ?? $default_href,
        'target' => $parsed['target'] ?? $default_target,
    ];
}

function ce_repeater_items($repeater_index = 0)
{
    global $post;
    if (!isset($post->ID))
        return null;
    $data = ce_get_fields($post->ID);
    $key = 'repeater_' . $repeater_index;
    return $data[$key]['items'] ?? null;
}

function get_ce_field($key, $default = '')
{
    return ce_field($key, $default);
}

function get_ce_field_image($key, $default_url = '')
{
    return ce_field_image($key, $default_url);
}

function get_ce_field_link($key, $default_text = '', $default_href = '#', $default_target = '')
{
    return ce_field_link($key, $default_text, $default_href, $default_target);
}
