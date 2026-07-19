<?php
/**
 * Header CTA shortcode and styles.
 *
 * @package Naviga
 */

namespace Naviga\Inc;

use Naviga\Traits\Singleton;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Renders the Sign In / Subscribe / My Account / Sign Out group.
 *
 * Every link is emitted on every render; CSS shows only the ones that apply
 * to the current user state, which is signalled by a `naviga-state--*` class
 * the Engage loader puts on <html> via its publicEventHandlers.
 *
 * State → visible CTAs:
 *  - anonymous   : Sign In, Subscribe
 *  - registered  : Subscribe, My Account, Sign Out
 *  - subscribed  : My Account, Sign Out
 *
 * Use with: [naviga_cta]
 */
class Cta {

	use Singleton;

	protected function __construct() {
		add_shortcode( 'naviga_cta', [ $this, 'render' ] );
		add_action( 'wp_enqueue_scripts', [ $this, 'enqueue' ] );
	}

	/**
	 * Enqueue the CTA stylesheet on every page so the header CTAs are styled
	 * regardless of where the shortcode is placed.
	 */
	public function enqueue(): void {
		wp_enqueue_style(
			'naviga-cta',
			NAVIGA_PLUGIN_URL . 'assets/css/cta.css',
			[],
			NAVIGA_VERSION
		);
	}

	/**
	 * Render the CTA group.
	 *
	 * @return string
	 */
	public function render(): string {
		$links = Links::get_instance()->get_links();

		ob_start();
		?>
		<div class="naviga-cta" data-naviga-cta>
			<a class="naviga-cta__link naviga-cta__link--signin"    href="<?php echo esc_url( $links['signin'] ); ?>"><?php esc_html_e( 'Sign In', 'naviga' ); ?></a>
			<a class="naviga-cta__link naviga-cta__link--subscribe" href="<?php echo esc_url( $links['subscribe'] ); ?>"><?php esc_html_e( 'Subscribe', 'naviga' ); ?></a>
			<a class="naviga-cta__link naviga-cta__link--account"   href="<?php echo esc_url( $links['account'] ); ?>"><?php esc_html_e( 'My Account', 'naviga' ); ?></a>
			<a class="naviga-cta__link naviga-cta__link--signout"   href="<?php echo esc_url( $links['signout'] ); ?>"><?php esc_html_e( 'Sign Out', 'naviga' ); ?></a>
		</div>
		<?php
		return (string) ob_get_clean();
	}
}
