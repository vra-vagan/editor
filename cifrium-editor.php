<?php

/**
 * Plugin Name: Cifrium Editor
 * Description: Визуальный редактор страниц Цифриум.
 * Version: 1.0.0
 * Author: Cifrium
 */

if (!defined('ABSPATH')) exit;

define('CE_PATH', plugin_dir_path(__FILE__));
define('CE_URL', plugin_dir_url(__FILE__));
define('CE_VERSION', defined('WP_DEBUG') && WP_DEBUG ? filemtime(CE_PATH . 'assets/editor.js') : '1.0.0');

require_once CE_PATH . 'includes/class-ce-processor.php';
require_once CE_PATH . 'includes/class-ce-fields.php';
require_once CE_PATH . 'includes/class-ce-ajax.php';
require_once CE_PATH . 'includes/class-ce-meta-box.php';
require_once CE_PATH . 'includes/class-ce-frontend.php';
require_once CE_PATH . 'includes/class-ce-preview.php';
require_once CE_PATH . 'includes/class-ce-rest.php';

new CE_Meta_Box();
new CE_Ajax();
new CE_Frontend();

global $ce_preview_instance;
$ce_preview_instance = new CE_Preview();

new CE_Rest();
