<?php

/**
 * Plugin Name: Cifrium Editor
 * Description: Визуальный редактор страниц Цифриум.
 * Version: 1.0.0
 * Author: Cifrium
 */

if (!defined('ABSPATH'))
    exit;

define('CE_PATH', plugin_dir_path(__FILE__));
define('CE_URL', plugin_dir_url(__FILE__));
$version = '1.0.0';
if (defined('WP_DEBUG') && WP_DEBUG) {
    $files = glob(CE_PATH . 'assets/editor/*.js');
    $css_file = CE_PATH . 'assets/editor.css';

    if ($css_file && file_exists($css_file)) {
        if ($files === false) {
            $files = [];
        }
        $files[] = $css_file;
    }

    if (!empty($files)) {
        $mtimes = array_map('filemtime', $files);
        $version = (string) max($mtimes);
    }
}
define('CE_VERSION', $version);

require_once CE_PATH . 'includes/ce-fields.php';
require_once CE_PATH . 'includes/class-ce-ajax.php';
require_once CE_PATH . 'includes/class-ce-meta-box.php';
require_once CE_PATH . 'includes/class-ce-preview.php';
require_once CE_PATH . 'includes/class-ce-rest.php';

new CE_Meta_Box();
new CE_Ajax();

global $ce_preview_instance;
$ce_preview_instance = new CE_Preview();

new CE_Rest();


