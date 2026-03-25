<?php

if (!defined('ABSPATH') || !defined('CE_EDITOR_PREVIEW'))
    exit;

global $ce_preview_instance, $wp_scripts;

$original = $ce_preview_instance->getOriginalTemplate();
if (!$original || !file_exists($original)) {
    wp_die('Template not found: ' . esc_html($original), 404);
}

do_action('wp_enqueue_scripts');

if ($wp_scripts instanceof WP_Scripts) {
    $wp_scripts->queue = [];
}

$fields_script = $ce_preview_instance->buildFieldsScript();
$editor_assets = $ce_preview_instance->buildEditorAssets();

?><!DOCTYPE html>
<html <?php language_attributes(); ?>>

<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <?php wp_print_styles(); ?>
    <link rel="stylesheet" href="<?php echo esc_url(CE_URL . 'assets/editor-iframe.css?v=' . CE_VERSION); ?>">
</head>

<body>
    <?php load_template($original, false); ?>
    <?php echo $fields_script . "\n"; ?>
    <?php echo $editor_assets . "\n"; ?>
</body>

</html>