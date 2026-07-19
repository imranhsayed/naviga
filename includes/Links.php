<?php
/**
 * Naviga-related URLs the plugin and front-end JS need.
 *
 * @package Naviga
 */

namespace Naviga\Inc;

use Naviga\Traits\Singleton;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Single source of truth for the Subscribe / Auth0 destinations the header
 * CTAs and (later) the activation page need to know about.
 *
 * Override via the `naviga_links` filter.
 */
class Links {

	use Singleton;

	/**
	 * Get the resolved link map.
	 *
	 * Keys:
	 *  - signin    : Auth0 Universal Login URL
	 *  - signout   : Auth0 logout URL
	 *  - subscribe : Naviga Subscribe "Coffee Cup" / checkout URL
	 *  - account   : Subscriber Concierge self-service URL
	 *  - activate  : Print-activation landing page on the WP site
	 */
	public function get_links(): array {
		$defaults = [
			'signin'    => '#naviga-signin',
			'signout'   => '#naviga-signout',
			'subscribe' => '#naviga-subscribe',
			'account'   => '#naviga-account',
			'activate'  => home_url( '/activate/' ),
		];

		/**
		 * Filter the Naviga link map.
		 *
		 * @param array $defaults Default URLs keyed by purpose.
		 */
		return (array) apply_filters( 'naviga_links', $defaults );
	}
}
