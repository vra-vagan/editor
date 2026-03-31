<?php

if (!defined('ABSPATH'))
    exit;

$_ce_context_fields = null;
$_ce_repeater_index = 0;
$_ce_root_fields = null;

function ce_get_fields($post_id)
{
    static $cache = [];

    if (isset($cache[$post_id])) {
        return $cache[$post_id];
    }

    $raw = get_post_meta($post_id, '_ce_fields', true);
    if (!$raw) {
        $cache[$post_id] = [];
        return [];
    }

    $data = json_decode($raw, true);
    $cache[$post_id] = is_array($data) ? $data : [];
    return $cache[$post_id];
}

function ce_is_preview(): bool
{
    return defined('CE_EDITOR_PREVIEW') && CE_EDITOR_PREVIEW;
}

function ce_get_value(string $key, string $default = ''): string
{
    global $post, $_ce_context_fields;

    static $post_cache = [];

    if ($_ce_context_fields !== null) {
        $entry = $_ce_context_fields[$key] ?? null;
        if (!$entry || !empty($entry['_deleted']))
            return $default;
        return $entry['value'] ?? $default;
    }

    if (!isset($post->ID))
        return $default;

    $post_id = $post->ID;

    if (!isset($post_cache[$post_id])) {
        $post_cache[$post_id] = ce_get_fields($post_id);
    }

    $data = $post_cache[$post_id];

    if (!isset($data[$key]))
        return $default;

    $entry = $data[$key];
    if (!empty($entry['_deleted']))
        return '';

    return $entry['value'] ?? $default;
}

function ce_build_attrs(array $options, string $key): string
{
    $attrs = '';
    if (!empty($options['class']))
        $attrs .= ' class="' . esc_attr($options['class']) . '"';
    if (!empty($options['id']))
        $attrs .= ' id="' . esc_attr($options['id']) . '"';
    if (!empty($options['style']))
        $attrs .= ' style="' . esc_attr($options['style']) . '"';
    if (!empty($options['width']))
        $attrs .= ' width="' . esc_attr($options['width']) . '"';
    if (!empty($options['height']))
        $attrs .= ' height="' . esc_attr($options['height']) . '"';
    if (ce_is_preview()) {
        $attrs .= ' data-ce-field="' . esc_attr($key) . '"';
        $default = $options['default'] ?? $options['default_text'] ?? '';
        if ($default !== '')
            $attrs .= ' data-ce-default="' . esc_attr($default) . '"';
        if (!empty($options['data-ce-relative-field']))
            $attrs .= ' data-ce-relative-field';
    }
    return $attrs;
}

function ce_section_shown(string $id): bool
{
    global $post;
    if (ce_is_preview()) return true;
    $post_id = isset($post->ID) ? $post->ID : get_the_ID();
    $fields = $post_id ? ce_get_fields($post_id) : [];
    $settings = $fields['section_' . $id] ?? null;
    return !($settings !== null && !empty($settings['hidden']));
}

function ce_section(string $id): string
{
    global $post;
    $attrs = 'id="' . esc_attr($id) . '" data-ce-section="' . esc_attr($id) . '"';
    if (!ce_is_preview()) {
        $post_id = isset($post->ID) ? $post->ID : get_the_ID();
        $fields = $post_id ? ce_get_fields($post_id) : [];
        $settings = $fields['section_' . $id] ?? null;
        $style = '';
        if ($settings !== null) {
            if (!empty($settings['bg']))
                $style .= 'background:' . $settings['bg'] . ';';
            if (!empty($settings['animate']))
                $attrs .= ' data-animate="true"';
        } else {
            $attrs .= ' data-animate="true"';
        }
        if ($style !== '')
            $attrs .= ' style="' . esc_attr($style) . '"';
    }
    return $attrs;
}

function ce_text(string $key, array $options = []): string
{
    $value = ce_get_value($key, $options['default'] ?? '');
    $tag = $options['tag'] ?? 'p';
    $attrs = ce_build_attrs($options, $key);
    return '<' . $tag . $attrs . '>' . esc_html($value) . '</' . $tag . '>';
}

function ce_image(string $key, array $options = []): string
{
    if (!empty($options['noneditable'])) {
        $src = esc_url(ce_get_value($key, '') ?: ($options['default'] ?? ''));
        $alt = esc_attr($options['alt_default'] ?? '');
        $extra = '';
        if (!empty($options['class']))
            $extra .= ' class="' . esc_attr($options['class']) . '"';
        if (!empty($options['width']))
            $extra .= ' width="' . esc_attr($options['width']) . '"';
        if (!empty($options['height']))
            $extra .= ' height="' . esc_attr($options['height']) . '"';
        if (!empty($options['style']))
            $extra .= ' style="' . esc_attr($options['style']) . '"';
        return '<img src="' . $src . '" alt="' . $alt . '"' . $extra . '>';
    }

    $src = esc_url(ce_get_value($key, '') ?: ($options['default'] ?? ''));

    $alt = '';
    if (!empty($options['alt_key'])) {
        $alt = esc_attr(ce_get_value($options['alt_key'], $options['alt_default'] ?? ''));
    } elseif (!empty($options['alt_default'])) {
        $alt = esc_attr($options['alt_default']);
    }

    $attrs = ce_build_attrs($options, $key);
    return '<img src="' . $src . '" alt="' . $alt . '"' . $attrs . '>';
}

function ce_link(string $key, array $options = [], ?callable $callback = null): string
{
    global $_ce_context_fields, $post;

    $default_text = $options['default_text'] ?? '';
    $default_href = $options['default_href'] ?? '#';
    $default_target = $options['default_target'] ?? '';

    $text = $default_text;
    $href = $default_href;
    $target = $default_target;

    $fields = $_ce_context_fields ?? (isset($post->ID) ? ce_get_fields($post->ID) : []);
    $entry = $fields[$key] ?? null;
    if ($entry && empty($entry['_deleted'])) {
        $val = $entry['value'] ?? null;
        $parsed = is_array($val) ? $val : (is_string($val) ? json_decode($val, true) : null);
        if ($parsed) {
            $text = $parsed['text'] ?? $default_text;
            $href = $parsed['href'] ?? $default_href;
            $target = $parsed['target'] ?? $default_target;
        }
    }

    $attrs = ce_build_attrs($options, $key);
    $attrs .= ' href="' . esc_url($href) . '"';
    if ($target)
        $attrs .= ' target="' . esc_attr($target) . '"';

    if ($callback !== null) {
        ob_start();
        $callback();
        $inner = ob_get_clean();
    } else {
        $inner = esc_html($text);
    }

    return '<a' . $attrs . '>' . $inner . '</a>';
}

function ce_repeater(string $id, callable $callback): string
{
    global $post, $_ce_context_fields;

    $key = 'repeater_' . $id;

    if (ce_is_preview()) {
        ob_start();
        $callback([], 0);
        $template = ob_get_clean();
        return '<div data-ce-repeater="' . esc_attr($id) . '">'
            . '<div data-ce-repeater-template>' . $template . '</div>'
            . '</div>';
    }

    global $_ce_root_fields;
    $fields = $_ce_context_fields ?? (isset($post->ID) ? ce_get_fields($post->ID) : []);

    $in_snap = $_ce_context_fields !== null;
    $items = $fields[$key]['items']
        ?? ($in_snap ? ($_ce_root_fields[$key]['items'] ?? []) : []);

    if (empty($items)) {
        ob_start();
        $callback([]);
        return ob_get_clean();
    }

    $parent_context = $_ce_context_fields;
    global $_ce_repeater_index;
    $parent_index = $_ce_repeater_index;

    $out = '';
    $index = 1;
    try {
        foreach ($items as $snap) {
            if (!empty($snap['_deleted']))
                continue;

            $_ce_context_fields = $snap;
            $_ce_repeater_index = $index;

            ob_start();
            $callback($snap, $index);
            $out .= ob_get_clean();

            $index++;
        }
    } finally {
        $_ce_repeater_index = $parent_index;
        $_ce_context_fields = $parent_context;
    }

    return $out;
}

function ce_relative(string $id, $options = [], $callback = null): string
{
    global $post, $_ce_context_fields, $_ce_root_fields;

    $post_type = '';
    $tabs = false;
    $cb = null;

    if (is_array($options)) {
        if (isset($options['callback']) && is_callable($options['callback'])) {
            $cb = $options['callback'];
        } elseif ($callback !== null && is_callable($callback)) {
            $cb = $callback;
            $post_type = $options;
        }

        $post_type = $options['post_type'] ?? $post_type;
        $tabs = $options['tabs'] ?? false;
        $cb = $options['callback'] ?? $cb;
    } elseif (is_string($options) && $callback !== null && is_callable($callback)) {
        $post_type = $options;
        $cb = $callback;
    } elseif (is_callable($options)) {
        $cb = $options;
    }

    if (!is_callable($cb)) {
        return '';
    }

    $key = 'relative_' . $id;

    if (ce_is_preview()) {
        $post_id = get_the_ID();
        $fields = $post_id ? ce_get_fields($post_id) : [];
        $ids = $fields[$key]['ids'] ?? [];
        ob_start();
        $cb(0, [], 0);
        $template = ob_get_clean();
        $hide = empty($ids) ? ' style="display:none"' : '';
        $attr = $tabs ? 'data-ce-relative-tabs' : 'data-ce-relative';
        return '<div ' . $attr . '="' . esc_attr($id) . '" data-ce-post-type="' . esc_attr($post_type) . '">'
            . '<div data-ce-relative-template' . $hide . '>' . $template . '</div>'
            . '</div>';
    }

    if (!isset($post->ID)) {
        return '';
    }

    $fields = ce_get_fields($post->ID);
    $ids = $fields[$key]['ids'] ?? [];

    if (empty($ids)) {
        return '';
    }

    $prev_root = $_ce_root_fields;
    $prev_context = $_ce_context_fields;
    $out = '';
    $index = 0;

    try {
        foreach ($ids as $rel_post_id) {
            $rel_post_id = intval($rel_post_id);

            if (!$tabs) {
                $raw = get_post_meta($rel_post_id, '_ce_fields', true);
                $all = $raw ? json_decode($raw, true) : [];
                $data = is_array($all['_relative'] ?? null) ? $all['_relative'] : [];
                $_ce_root_fields = $all;
                $_ce_context_fields = $data;
            } else {
                $_ce_context_fields = null;
            }

            ob_start();
            $cb($rel_post_id, $tabs ? [] : ($data ?? []), $index);
            $out .= ob_get_clean();

            $index++;
        }
    } finally {
        $_ce_root_fields = $prev_root;
        $_ce_context_fields = $prev_context;
    }

    return $out;
}

function ce_form(string $key): string
{
    global $post;

    if (ce_is_preview()) {
        $post_id = get_the_ID();
        $data = $post_id ? ce_get_fields($post_id) : [];
        $shortcode = $data['form_' . $key]['shortcode'] ?? '';
        $form_id = $data['form_' . $key]['form_id'] ?? 0;
        $form_exists = $form_id && get_post($form_id) && get_post($form_id)->post_status === 'publish';
        $inner = ($shortcode && $form_exists) ? do_shortcode($shortcode) : '';
        return '<div data-ce-form="' . esc_attr($key) . '">' . $inner . '</div>';
    }

    if (!isset($post->ID))
        return '';

    $data = ce_get_fields($post->ID);
    $shortcode = $data['form_' . $key]['shortcode'] ?? '';

    if (!$shortcode)
        return '';

    return do_shortcode($shortcode);
}

function ce_link_file(string $key, array $options = []): string
{
    $default_text = $options['default_text'] ?? '';
    $default_href = $options['default_href'] ?? '#';

    $href = $default_href;
    $text = $default_text;

    global $_ce_context_fields, $post;
    $fields = $_ce_context_fields ?? (isset($post->ID) ? ce_get_fields($post->ID) : []);
    $entry = $fields[$key] ?? ($fields['_relative'][$key] ?? null);
    if ($entry && empty($entry['_deleted'])) {
        $val = $entry['value'] ?? null;
        $parsed = is_array($val) ? $val : (is_string($val) ? json_decode($val, true) : null);
        if ($parsed) {
            $text = $parsed['text'] ?? $default_text;
            $href = $parsed['href'] ?? $default_href;
        }
    }

    $attrs = ce_build_attrs($options, $key);
    if (ce_is_preview()) {
        $attrs .= ' data-ce-field-type="link_file"';
    }
    $attrs .= ' href="' . esc_url($href) . '" target="_blank" rel="noopener noreferrer"';

    return '<a' . $attrs . '>' . esc_html($text) . '</a>';
}

function get_ce_field($key, $default = '')
{
    return ce_get_value($key, $default);
}
