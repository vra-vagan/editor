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
        $fields = $fields_raw ? json_decode($fields_raw, true) : null;

        if (!is_array($fields) || empty($fields))
            return $this->stripCustomTags($html);

        $body_start = strpos($html, '<body');
        $body_end = strrpos($html, '</body>');

        if ($body_start === false || $body_end === false)
            return $this->stripCustomTags($html);

        $body_tag_end = strpos($html, '>', $body_start);
        if ($body_tag_end === false)
            return $this->stripCustomTags($html);

        $before = substr($html, 0, $body_tag_end + 1);
        $body = substr($html, $body_tag_end + 1, $body_end - $body_tag_end - 1);
        $after = substr($html, $body_end);

        $body = $this->processForms($body, $fields);

        $processor = new CE_Processor($fields);
        $body = $processor->process($body);

        return $before . $body . $after;
    }

    private function processForms(string $html, array $fields): string
    {
        return preg_replace_callback(
            '#<ce-form[^>]*id="([^"]+)"[^>]*>.*?</ce-form>#s',
            function ($matches) use ($fields) {
                $id = $matches[1];
                $shortcode = $fields['form_' . $id]['shortcode'] ?? '';
                if (!$shortcode) return '';
                return do_shortcode($shortcode);
            },
            $html
        );
    }

    private function stripCustomTags(string $html): string
    {
        $html = preg_replace('#<ce-relative-template>.*?</ce-relative-template>#s', '', $html);
        $html = preg_replace('#</?ce-repeater[^>]*>#', '', $html);
        $html = preg_replace('#</?ce-relative[^>]*>#', '', $html);
        $html = preg_replace('#</?ce-relative-tabs[^>]*>#', '', $html);
        $html = preg_replace('#</?ce-relative-container[^>]*>#', '', $html);
        $html = preg_replace('#<ce-form[^>]*>.*?</ce-form>#s', '', $html);
        return $html;
    }
}
