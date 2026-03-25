<?php

if (!defined('ABSPATH'))
    exit;

class CE_Processor
{

    private array $fields;

    public function __construct(array $fields)
    {
        $this->fields = $fields;
    }

    public function process(string $html): string
    {
        if (empty($html))
            return $html;

        $dom = new DOMDocument('1.0', 'UTF-8');

        libxml_use_internal_errors(true);
        $dom->loadHTML(
            '<?xml encoding="UTF-8">' . $html,
            LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD
        );
        libxml_clear_errors();

        $xpath = new DOMXPath($dom);

        $this->processSections($xpath);
        $this->processFlatFields($xpath);
        $this->processRepeaters($dom, $xpath);
        $this->processRelatives($dom, $xpath);
        $this->removeRelativeTemplates($xpath);
        $this->stripEditorAttributes($xpath);

        $result = $dom->saveHTML();
        $result = preg_replace('/<\?xml[^>]*>\n?/', '', $result);
        $result = html_entity_decode($result, ENT_HTML5, 'UTF-8');

        return $result;
    }

    private function processFlatFields(DOMXPath $xpath): void
    {
        $nodes = $xpath->query('//*[@data-ce-field]');
        if (!$nodes)
            return;

        $to_remove = [];

        foreach ($nodes as $node) {
            if ($this->isInsideRepeater($node))
                continue;
            if ($this->isInsideRelative($node))
                continue;

            $key = $node->getAttribute('data-ce-field');
            $entry = $this->fields[$key] ?? null;

            if ($entry === null)
                continue;

            if (!empty($entry['_deleted'])) {
                $to_remove[] = $node;
                continue;
            }

            $this->applyEntryToNode($node, $entry);
        }

        foreach ($to_remove as $node) {
            $node->parentNode?->removeChild($node);
        }
    }

    private function isInsideRelative(DOMNode $node): bool
    {
        $parent = $node->parentNode;
        while ($parent) {
            if ($parent instanceof DOMElement) {
                $tag = strtolower($parent->tagName);
                if ($tag === 'ce-relative-container' || $tag === 'ce-relative-tabs') {
                    return true;
                }
            }
            $parent = $parent->parentNode;
        }
        return false;
    }

    private function processRepeaters(DOMDocument $dom, DOMXPath $xpath): void
    {
        $repeaters = $xpath->query('//ce-repeater');
        if (!$repeaters)
            return;

        foreach ($repeaters as $repeater) {
            if ($this->isInsideRelative($repeater))
                continue;
            $id = $repeater->getAttribute('id');
            $key = 'repeater_' . ($id ?: '0');

            $saved_items = $this->fields[$key]['items'] ?? null;

            $orig_children = [];
            foreach ($repeater->childNodes as $child) {
                if ($child->nodeType === XML_ELEMENT_NODE) {
                    $orig_children[] = $child;
                }
            }

            if (empty($orig_children) || empty($saved_items)) {
                $this->unwrapRepeater($repeater);
                continue;
            }

            $orig_count = count($orig_children);

            while ($repeater->firstChild) {
                $repeater->removeChild($repeater->firstChild);
            }

            foreach ($saved_items as $snap) {
                $cloned = !empty($snap['_cloned']);
                $deleted = !empty($snap['_deleted']);

                if ($deleted)
                    continue;

                if ($cloned) {
                    $idx = $snap['_source_idx'] ?? 0;
                    $proto = $orig_children[min($idx, $orig_count - 1)] ?? $orig_children[0];
                    $new_node = $proto->cloneNode(true);
                } else {
                    $idx = intval($snap['_idx'] ?? 0);
                    $new_node = isset($orig_children[$idx])
                        ? $orig_children[$idx]->cloneNode(true)
                        : $orig_children[0]->cloneNode(true);
                }

                $this->applySnapToNode($new_node, $snap);
                $repeater->appendChild($new_node);
            }

            $index = 1;
            foreach ($repeater->childNodes as $child) {
                if ($child->nodeType !== XML_ELEMENT_NODE) continue;
                $index_nodes = (new DOMXPath($dom))->query('.//*[@data-ce-index]|self::*[@data-ce-index]', $child);
                foreach ($index_nodes as $el) {
                    while ($el->firstChild) $el->removeChild($el->firstChild);
                    $el->appendChild($dom->createTextNode((string) $index));
                }
                $index++;
            }

            $this->unwrapRepeater($repeater);
        }
    }

    private function applySnapToNode(DOMElement $item, array $snap): void
    {
        $item_xpath = new DOMXPath($item->ownerDocument);
        $fields = $item_xpath->query('.//*[@data-ce-field]', $item);
        if (!$fields)
            return;

        $to_remove = [];

        foreach ($fields as $node) {
            $key = $node->getAttribute('data-ce-field');
            $entry = $snap[$key] ?? null;
            if ($entry === null)
                continue;

            if (!empty($entry['_deleted'])) {
                $to_remove[] = $node;
                continue;
            }

            $this->applyEntryToNode($node, $entry);
        }

        foreach ($to_remove as $node) {
            $node->parentNode?->removeChild($node);
        }
    }

    private function applyEntryToNode(DOMElement $node, array $entry): void
    {
        if (!empty($entry['_deleted']))
            return;

        $value = $entry['value'] ?? null;
        if ($value === null)
            return;

        $tag = strtolower($node->tagName);

        if ($tag === 'img') {
            $node->setAttribute('src', is_string($value) ? $value : '');
            return;
        }

        if ($tag === 'a') {
            $parsed = is_array($value) ? $value : (is_string($value) ? json_decode($value, true) : null);
            if (!$parsed)
                return;
            if (isset($parsed['text'])) {
                while ($node->firstChild)
                    $node->removeChild($node->firstChild);
                $node->appendChild($node->ownerDocument->createTextNode($parsed['text']));
            }
            if (!empty($parsed['href']))
                $node->setAttribute('href', $parsed['href']);
            if (!empty($parsed['target']))
                $node->setAttribute('target', $parsed['target']);
            return;
        }

        while ($node->firstChild)
            $node->removeChild($node->firstChild);
        $node->appendChild($node->ownerDocument->createTextNode(is_string($value) ? $value : ''));
    }

    private function isInsideRepeater(DOMNode $node): bool
    {
        $parent = $node->parentNode;
        while ($parent) {
            if ($parent instanceof DOMElement && strtolower($parent->tagName) === 'ce-repeater') {
                return true;
            }
            $parent = $parent->parentNode;
        }
        return false;
    }

    private function processRelatives(DOMDocument $dom, DOMXPath $xpath): void
    {
        $relatives = $xpath->query('//ce-relative');
        if (!$relatives)
            return;

        foreach ($relatives as $relative) {
            $rel_id = $relative->getAttribute('id') ?: '0';
            $rel_key = 'relative_' . $rel_id;
            $ids = $this->fields[$rel_key]['ids'] ?? [];

            // Собираем данные постов один раз
            $posts_data = [];
            foreach ($ids as $post_id) {
                $post_id = intval($post_id);
                $fields_raw = get_post_meta($post_id, '_ce_fields', true);
                $relative_data = [];
                if ($fields_raw) {
                    $all = json_decode($fields_raw, true);
                    $relative_data = $all['_relative'] ?? [];
                }
                $posts_data[] = ['id' => $post_id, 'data' => $relative_data];
            }

            // Ищем ce-relative-tabs и ce-relative-container (на любой глубине внутри ce-relative)
            $rel_xpath = new DOMXPath($dom);
            $tabs_zone = $rel_xpath->query('.//ce-relative-tabs', $relative)->item(0);
            $container_zone = $rel_xpath->query('.//ce-relative-container', $relative)->item(0);
            $legacy_proto = null;

            if (!$tabs_zone && !$container_zone) {
                // Старый формат — ищем template прямо в ce-relative
                foreach ($relative->childNodes as $child) {
                    if ($child instanceof DOMElement && strtolower($child->tagName) === 'ce-relative-template') {
                        foreach ($child->childNodes as $tmplChild) {
                            if ($tmplChild instanceof DOMElement) {
                                $legacy_proto = $tmplChild->cloneNode(true);
                                break;
                            }
                        }
                        break;
                    }
                }
            }

            // Обрабатываем табы
            if ($tabs_zone !== null) {
                $tabs_proto = null;
                foreach ($tabs_zone->childNodes as $child) {
                    if ($child instanceof DOMElement && strtolower($child->tagName) === 'ce-relative-template') {
                        foreach ($child->childNodes as $tmplChild) {
                            if ($tmplChild instanceof DOMElement) {
                                $tabs_proto = $tmplChild->cloneNode(true);
                                break;
                            }
                        }
                        break;
                    }
                }
                while ($tabs_zone->firstChild) {
                    $tabs_zone->removeChild($tabs_zone->firstChild);
                }
                if ($tabs_proto !== null && !empty($posts_data)) {
                    foreach ($posts_data as $post) {
                        $tab_node = $tabs_proto->cloneNode(true);
                        // Вставляем название записи как текст
                        while ($tab_node->firstChild) $tab_node->removeChild($tab_node->firstChild);
                        $tab_node->appendChild($dom->createTextNode(get_the_title($post['id'])));
                        $tabs_zone->appendChild($tab_node);
                    }
                }
                $this->unwrapRepeater($tabs_zone);
            }

            // Обрабатываем контент
            $active_zone = $container_zone ?? $relative;
            $content_proto = null;

            if ($container_zone !== null) {
                foreach ($container_zone->childNodes as $child) {
                    if ($child instanceof DOMElement && strtolower($child->tagName) === 'ce-relative-template') {
                        foreach ($child->childNodes as $tmplChild) {
                            if ($tmplChild instanceof DOMElement) {
                                $content_proto = $tmplChild->cloneNode(true);
                                break;
                            }
                        }
                        break;
                    }
                }
                while ($container_zone->firstChild) {
                    $container_zone->removeChild($container_zone->firstChild);
                }
            } else {
                // Старый формат
                $content_proto = $legacy_proto;
                while ($relative->firstChild) {
                    $relative->removeChild($relative->firstChild);
                }
            }

            if ($content_proto !== null && !empty($posts_data)) {
                foreach ($posts_data as $post) {
                    $node = $content_proto->cloneNode(true);
                    $active_zone->appendChild($node);
                    $node_xpath = new DOMXPath($node->ownerDocument);
                    $this->applyRelativeDataToNode($node, $node_xpath, $post['data'], $post['id']);
                }
            }

            if ($container_zone !== null) {
                $this->unwrapRepeater($container_zone);
            }

            $this->unwrapRepeater($relative);
        }
    }

    private function applyRelativeDataToNode(DOMElement $node, DOMXPath $xpath, array $data, int $post_id): void
    {
        $fields = $xpath->query('.//*[@data-ce-field]', $node);
        if (!$fields)
            return;

        foreach ($fields as $el) {
            $key = $el->getAttribute('data-ce-field');
            $entry = $data[$key] ?? null;
            if ($entry === null)
                continue;
            $this->applyEntryToNode($el, $entry);
        }

        $repeaters = $xpath->query('.//ce-repeater', $node);
        if ($repeaters) {
            foreach ($repeaters as $repeater) {
                $rep_id = $repeater->getAttribute('id') ?: '0';
                $rep_key = 'repeater_' . $rep_id;
                $saved = $data[$rep_key]['items'] ?? null;

                $orig = [];
                foreach ($repeater->childNodes as $child) {
                    if ($child->nodeType === XML_ELEMENT_NODE)
                        $orig[] = $child;
                }

                if (!empty($saved) && !empty($orig)) {
                    while ($repeater->firstChild)
                        $repeater->removeChild($repeater->firstChild);
                    foreach ($saved as $snap) {
                        if (!empty($snap['_deleted']))
                            continue;
                        $idx = intval($snap['_idx'] ?? 0);
                        $proto = $orig[min($idx, count($orig) - 1)] ?? $orig[0];
                        $new = $proto->cloneNode(true);
                        $this->applySnapToNode($new, $snap);
                        $repeater->appendChild($new);
                    }

                    $index = 1;
                    foreach ($repeater->childNodes as $child) {
                        if ($child->nodeType !== XML_ELEMENT_NODE) continue;
                        $index_nodes = (new DOMXPath($repeater->ownerDocument))->query('.//*[@data-ce-index]|self::*[@data-ce-index]', $child);
                        foreach ($index_nodes as $el) {
                            while ($el->firstChild) $el->removeChild($el->firstChild);
                            $el->appendChild($repeater->ownerDocument->createTextNode((string) $index));
                        }
                        $index++;
                    }
                }

                $this->unwrapRepeater($repeater);
            }
        }
    }

    private function unwrapRepeater(DOMElement $repeater): void
    {
        $parent = $repeater->parentNode;
        if (!$parent)
            return;
        $children = [];
        foreach ($repeater->childNodes as $child) {
            $children[] = $child;
        }
        foreach ($children as $child) {
            $parent->insertBefore($child, $repeater);
        }
        $parent->removeChild($repeater);
    }
    private function removeRelativeTemplates(DOMXPath $xpath): void
    {
        // Удаляем остаточные ce-relative-template которые не были обработаны
        $nodes = $xpath->query('//ce-relative-template');
        if ($nodes) {
            $toRemove = [];
            foreach ($nodes as $node) {
                $toRemove[] = $node;
            }
            foreach ($toRemove as $node) {
                $node->parentNode?->removeChild($node);
            }
        }
    }

    private function processSections(DOMXPath $xpath): void
    {
        $nodes = $xpath->query('//*[@data-ce-section]');
        if (!$nodes)
            return;

        $to_remove = [];

        foreach ($nodes as $node) {
            $section_id = $node->getAttribute('data-ce-section');
            $key = 'section_' . $section_id;
            $settings = $this->fields[$key] ?? null;

            if ($settings === null)
                continue;

            if (!empty($settings['hidden'])) {
                $to_remove[] = $node;
                continue;
            }

            if (!empty($settings['bg'])) {
                $existing = $node->getAttribute('style');
                $bg = 'background:' . $settings['bg'] . ';';
                $node->setAttribute('style', $existing ? rtrim($existing, ';') . ';' . $bg : $bg);
            }

            if (!empty($settings['animate'])) {
                $node->setAttribute('data-animate', 'true');
            } else {
                $node->removeAttribute('data-animate');
            }
        }

        foreach ($to_remove as $node) {
            $node->parentNode?->removeChild($node);
        }
    }

    private function stripEditorAttributes(DOMXPath $xpath): void
    {
        $attrs = ['data-ce-field', 'data-ce-relative-field', 'data-ce-default', 'data-ce-ignore', 'data-ce-section', 'data-ce-index'];
        foreach ($attrs as $attr) {
            $nodes = $xpath->query('//*[@' . $attr . ']');
            if (!$nodes)
                continue;
            foreach ($nodes as $node) {
                $node->removeAttribute($attr);
            }
        }
    }

}
