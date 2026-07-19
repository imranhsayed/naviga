<?php
/**
 * Naviga Plugin
 *
 * Integrates Naviga Engage on the site. Engage handles article counting,
 * metering, and paywall display itself based on rules configured in the
 * Engage admin — this plugin only injects the loader script and points it
 * at the right tenant/config.
 *
 * Also ships a [naviga_cta] shortcode that renders the Sign In /
 * Subscribe / My Account / Sign Out group, with visibility driven by the
 * naviga-state--* body class the loader's event handlers set.
 *
 * @package Naviga
 * @since   0.1.0
 *
 * Plugin Name: Naviga
 * Description: Loads the Naviga Engage initialization script and exposes filterable Subscribe links + a header CTA shortcode.
 * Version:     0.3.0
 * Author:      Your Name
 * Text Domain: naviga
 */

namespace Naviga;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

define( 'NAVIGA_VERSION', '0.3.0' );
define( 'NAVIGA_PLUGIN_DIR', plugin_dir_path( __FILE__ ) );
define( 'NAVIGA_PLUGIN_URL', plugin_dir_url( __FILE__ ) );

require_once NAVIGA_PLUGIN_DIR . 'traits/trait-singleton.php';
require_once NAVIGA_PLUGIN_DIR . 'includes/Links.php';
require_once NAVIGA_PLUGIN_DIR . 'includes/Loader.php';
require_once NAVIGA_PLUGIN_DIR . 'includes/Cta.php';

use Naviga\Traits\Singleton;
use Naviga\Inc\Cta;
use Naviga\Inc\Links;
use Naviga\Inc\Loader;

/**
 * Main plugin class.
 *
 * @since 0.1.0
 */
final class NavigaPlugin {

	use Singleton;

	protected function __construct() {
		Links::get_instance();
		Loader::get_instance();
		Cta::get_instance();
	}
}

NavigaPlugin::get_instance();
