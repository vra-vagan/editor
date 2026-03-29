<?php

if (!defined('ABSPATH'))
    exit;

class CE_Frontend
{
    public function __construct()
    {
        add_action('template_redirect', [$this, 'startBuffer'], 20);
    }

    public function startBuffer(): void
    {
        if (is_admin())
            return;
        if (defined('CE_EDITOR_PREVIEW') && CE_EDITOR_PREVIEW)
            return;
        if (!is_singular())
            return;

        ob_start([$this, 'processOutput']);
    }

    public function processOutput(string $html): string
    {
        if (empty($html))
            return $html;

        $post_id = get_queried_object_id();
        if (!$post_id)
            return $html;

        $fields_raw = get_post_meta($post_id, '_ce_fields', true);
        $fields = $fields_raw ? json_decode($fields_raw, true) : [];

        if (!is_array($fields))
            $fields = [];

        $html = $this->processSections($html, $fields);

        return $html;
    }

    private function processSections(string $html, array $fields): string
    {
        libxml_use_internal_errors(true);

        $dom = new DOMDocument('1.0', 'UTF-8');
        $dom->loadHTML($html, LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);

        $xpath = new DOMXPath($dom);
        $nodes = $xpath->query('//*[@data-ce-section]');

        foreach ($nodes as $node) {
            $section_id = $node->getAttribute('data-ce-section');
            $key = 'section_' . $section_id;
            $settings = $fields[$key] ?? null;

            if ($settings === null) {
                $node->setAttribute('data-animate', 'true');
                continue;
            }

            if (!empty($settings['hidden'])) {
                $node->parentNode->removeChild($node);
                continue;
            }

            if (!empty($settings['animate'])) {
                $node->setAttribute('data-animate', 'true');
            }

            if (!empty($settings['bg'])) {
                $style = $node->getAttribute('style');
                $style .= 'background:' . $settings['bg'] . ';';
                $node->setAttribute('style', $style);
            }
        }

        return $dom->saveHTML();
    }

    private function addAttrToTag(string $tag, string $attr, string $value): string
    {
        return preg_replace('#(\s*/?>)$#', ' ' . $attr . '="' . esc_attr($value) . '"$1', $tag);
    }

    private function addStyleToTag(string $tag, string $style): string
    {
        if (preg_match('#\bstyle="([^"]*)"#', $tag))
            return preg_replace('#\bstyle="([^"]*)"#', 'style="$1' . $style . '"', $tag);
        return preg_replace('#(\s*/?>)$#', ' style="' . $style . '"$1', $tag);
    }
}
