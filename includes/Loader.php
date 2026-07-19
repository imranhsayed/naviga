<?php
/**
 * Naviga Engage loader injection.
 *
 * @package Naviga
 */

namespace Naviga\Inc;

use Naviga\Traits\Singleton;

if ( ! defined( 'ABSPATH' ) ) {
	exit;
}

/**
 * Drops the Naviga Engage loader and MG2Loader.init() call in the footer,
 * and a tiny session pre-paint script in <head> so signed-in users see the
 * correct CTAs on first paint instead of flashing the anonymous fallback.
 *
 * Three Naviga plugins are initialized together (matches the reference adapter
 * in reference/index (1).ts):
 *   - FP  : visitor fingerprint, needed for anonymous metering
 *   - DL  : g2Insights datalayer (GTM / collectors)
 *   - NXT : Engage paywall / metering, with Auth0 authSettings embedded
 *
 * Engage owns article counting, bucket sorting (Free / Metered / Premium), and
 * paywall rendering itself based on rules configured in the Engage admin. The
 * site only has to load the loader and call MG2Loader.init().
 *
 * Docs:
 *  - https://docs.navigaglobal.com/engage/-MGi9-KKLwnWfoD36Ot6/getting-started-with-engage/configuring-engage-on-your-website/setting-up-the-inititalization-script
 */
class Loader {

	use Singleton;

	protected function __construct() {
		add_action( 'wp_head',   [ $this, 'print_session_prepaint' ], 1 );
		add_action( 'wp_footer', [ $this, 'print_loader' ], 1 );
	}

	/**
	 * Synchronous head script — runs before <body> paints.
	 *
	 * Looks for the Auth0 session cookie (`auth0_sub` by default, filterable
	 * via `naviga_session_cookie`) and stamps the correct state class on
	 * <html> right away. The Engage event handlers in the footer refine this
	 * later (e.g. promote to "subscribed" on onHasAccess), but the first
	 * paint already shows the right CTAs.
	 */
	public function print_session_prepaint(): void {
		$cookie_name = $this->get_session_cookie_name();
		?>
		<script>
		( function () {
			var cookieName = <?php echo wp_json_encode( $cookie_name ); ?>;
			var pattern    = new RegExp( '(?:^|;\\s*)' + cookieName + '=' );
			var hasSession = pattern.test( document.cookie );
			document.documentElement.classList.add( hasSession ? 'naviga-state--registered' : 'naviga-state--anonymous' );
		} )();
		</script>
		<?php
	}

	/**
	 * Print the Engage loader and init call, just before </body>.
	 *
	 * Per the Engage docs, this must be the first script in the end-of-body
	 * block so the init runs after the DOM is ready but before any other
	 * script that depends on Engage's authorization events.
	 */
	public function print_loader(): void {
		$config = $this->get_init_config();
		$cdn    = $this->get_cdn_url();

		if ( empty( $cdn ) || empty( $config['engage']['clientCode'] ) || empty( $config['engage']['siteCode'] ) ) {
			return;
		}

		$article_id    = $this->get_article_id();
		$redirect_path = $this->get_auth0_redirect_path();
		$page_tag      = $this->get_page_tag();
		$plugins       = $this->build_plugins( $config );
		$plugins_json  = wp_json_encode( $plugins );
		?>
		<script src="<?php echo esc_url( $cdn ); ?>"></script>
		<script>
		( function () {
			var html = document.documentElement;
			function setState( state ) {
				html.classList.remove( 'naviga-state--anonymous', 'naviga-state--registered', 'naviga-state--subscribed' );
				html.classList.add( 'naviga-state--' + state );
			}

			var plugins      = <?php echo $plugins_json; // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- JSON-encoded config. ?>;
			var redirectPath = <?php echo wp_json_encode( $redirect_path ); ?>;

			// Resolve the Auth0 redirect_uri against the live origin. PHP can't
			// know the current scheme+host reliably (CDN, multisite, proxies),
			// so we substitute the placeholder client-side.
			plugins.forEach( function ( p ) {
				if ( p.name === 'NXT' && p.initOptions.authSettings && p.initOptions.authSettings.redirect_uri === '__NAVIGA_REDIRECT_URI__' ) {
					p.initOptions.authSettings.redirect_uri = location.origin + redirectPath;
				}
			} );

			<?php if ( null !== $article_id ) : ?>
			// Attach articleIdProvider on the NXT plugin so Engage uses the WP
			// post ID instead of falling back to the page URL. Stable IDs
			// survive slug / permalink changes.
			plugins.forEach( function ( p ) {
				if ( p.name === 'NXT' ) {
					p.initOptions.articleIdProvider = function () {
						return <?php echo wp_json_encode( $article_id ); ?>;
					};
				}
			} );
			<?php endif; ?>

			// Wire publicEventHandlers on the NXT plugin. These both log to
			// the console (for QA) and flip the state class on <html> so the
			// CTA shortcode shows the right group.
			plugins.forEach( function ( p ) {
				if ( p.name !== 'NXT' ) { return; }
				p.initOptions.publicEventHandlers = {
					onInit:                    function ( e ) { window.console && console.log( '[Naviga] onInit', e ); },
					onNotAuthorized:           function ( e ) { setState( 'anonymous' );  window.console && console.log( '[Naviga] onNotAuthorized', e ); },
					onAuthorized:              function ( e ) { setState( 'registered' ); window.console && console.log( '[Naviga] onAuthorized', e ); },
					onHasNoActiveSubscription: function ( e ) { setState( 'registered' ); window.console && console.log( '[Naviga] onHasNoActiveSubscription', e ); },
					onHasAccess:               function ( e ) {
						// onHasAccess fires on any Free-bucket pageview, including non-subscribers on a free article.
						// Only promote to "subscribed" when the user is already registered.
						if ( html.classList.contains( 'naviga-state--registered' ) ) {
							setState( 'subscribed' );
						}
						window.console && console.log( '[Naviga] onHasAccess', e );
					},
					onHasAccessNotEntitled:    function ( e ) { window.console && console.log( '[Naviga] onHasAccessNotEntitled', e ); }
				};
			} );

			<?php if ( null !== $page_tag ) : ?>
			// Engage's meter rules use a "JS Var" qualifier that reads
			// window.pageTag to classify each pageview (metered /
			// premium_locked / registration_locked / not_metered). Must be
			// set BEFORE MG2Loader.init() so the first rule evaluation sees it.
			window.pageTag = <?php echo wp_json_encode( $page_tag ); ?>;
			<?php endif; ?>

			if ( typeof MG2Loader !== 'undefined' ) {
				MG2Loader.init( { plugins: plugins } );
			}
		} )();
		</script>
		<?php
	}

	/**
	 * Build the three-plugin array passed to MG2Loader.init().
	 *
	 * Shape mirrors reference/index (1).ts so a future swap to the upstream
	 * adapter is a straight transcription.
	 *
	 * articleIdProvider and authSettings.redirect_uri are filled in JS-side
	 * because functions can't survive JSON encoding and the live origin isn't
	 * reliably knowable from PHP.
	 *
	 * @param array $config Resolved init config.
	 * @return array
	 */
	private function build_plugins( array $config ): array {
		$environment = (string) ( $config['environment'] ?? '' );
		$debug       = (bool) ( $config['debug'] ?? false );
		$auth0       = (array) ( $config['auth0'] ?? [] );
		$engage      = (array) ( $config['engage'] ?? [] );
		$fingerprint = (array) ( $config['fingerprint'] ?? [] );
		$g2_insights = (array) ( $config['g2Insights'] ?? [] );

		$fp_plugin = [
			'name'        => 'FP',
			'initOptions' => [
				'environment' => $environment,
				'version'     => (string) ( $fingerprint['version'] ?? '' ),
			],
		];

		$dl_plugin = [
			'name'        => 'DL',
			'initOptions' => [
				'collectors'  => array_values( (array) ( $g2_insights['collectors'] ?? [] ) ),
				'containerId' => (string) ( $g2_insights['containerId'] ?? '' ),
				'tagManager'  => (string) ( $g2_insights['tagManager'] ?? '' ),
				'version'     => (string) ( $g2_insights['version'] ?? '' ),
			],
		];

		$nxt_init = [
			'clientCode'  => (string) ( $engage['clientCode'] ?? '' ),
			'configCode'  => (string) ( $engage['configCode'] ?? '' ),
			'siteCode'    => (string) ( $engage['siteCode'] ?? '' ),
			'debug'       => $debug,
			'environment' => $environment,
		];

		// attr / settingsKey are market scoping keys. Engage uses settingsKey to
		// load the right variable set / paywall template and attr as the config
		// name suffix. Only emit when set — tenants without market scoping omit them.
		if ( ! empty( $engage['attr'] ) ) {
			$nxt_init['attr'] = (string) $engage['attr'];
		}
		if ( ! empty( $engage['settingsKey'] ) ) {
			$nxt_init['settingsKey'] = (string) $engage['settingsKey'];
		}

		if ( ! empty( $auth0['clientId'] ) && ! empty( $auth0['domain'] ) ) {
			// Auth0's SDK expects snake_case keys here, and `domain` must be a
			// bare hostname (the SDK prepends https:// itself). Strip any
			// scheme + trailing slash defensively so configs in either form
			// ("login.example.com" or "https://login.example.com/") work.
			$domain = (string) $auth0['domain'];
			$domain = (string) preg_replace( '#^https?://#i', '', $domain );
			$domain = rtrim( $domain, '/' );

			// Engage bundles the Auth0 SDK itself — we don't load it separately.
			$nxt_init['authSettings'] = [
				'client_id'    => (string) $auth0['clientId'],
				'domain'       => $domain,
				'redirect_uri' => '__NAVIGA_REDIRECT_URI__', // placeholder swapped in JS for location.origin.
			];
		}

		$nxt_plugin = [
			'name'        => 'NXT',
			'initOptions' => $nxt_init,
		];

		return [ $fp_plugin, $dl_plugin, $nxt_plugin ];
	}

	/**
	 * Resolved init config. All values default to empty — supply your tenant
	 * credentials via the `naviga_init_config` filter.
	 *
	 * Shape:
	 *  - environment (string)        — "stage" or "prod"
	 *  - debug (bool)
	 *  - auth0.clientId (string)     — Auth0 application client id
	 *  - auth0.domain (string)       — Auth0 custom domain (no scheme)
	 *  - engage.clientCode (string)
	 *  - engage.siteCode (string)
	 *  - engage.configCode (string)
	 *  - engage.attr (string, optional)        — market/site code
	 *  - engage.settingsKey (string, optional) — market settings key
	 *  - fingerprint.version (string)
	 *  - g2Insights.collectors (string[])
	 *  - g2Insights.containerId (string)
	 *  - g2Insights.tagManager (string)
	 *  - g2Insights.version (string)
	 */
	private function get_init_config(): array {
		$defaults = [
			'environment' => 'stage',
			'debug'       => false,
			'auth0'       => [
				'clientId' => '',
				'domain'   => '',
			],
			'engage'      => [
				'clientCode' => '',
				'siteCode'   => '',
				'configCode' => '',
			],
			'fingerprint' => [
				'version' => '',
			],
			'g2Insights'  => [
				'collectors'  => [],
				'containerId' => '',
				'tagManager'  => 'GTM',
				'version'     => '',
			],
		];

		/**
		 * Filter the Naviga init config.
		 *
		 * @param array $defaults Nested config (auth0, engage, fingerprint, g2Insights, plus environment + debug).
		 */
		return (array) apply_filters( 'naviga_init_config', $defaults );
	}

	/**
	 * The loader CDN URL. Override via the `naviga_loader_cdn_url` filter.
	 */
	private function get_cdn_url(): string {
		/**
		 * Filter the Engage loader CDN URL.
		 *
		 * @param string $url CDN URL (empty by default — must be set via the filter).
		 */
		return (string) apply_filters( 'naviga_loader_cdn_url', '' );
	}

	/**
	 * Auth0 callback path on this WordPress site. Must exist as a page (or
	 * rewrite) at this URL and must be whitelisted in Auth0's "Allowed
	 * Callback URLs" for the application. See README → "The /auth0-redirect/
	 * page" for why.
	 */
	private function get_auth0_redirect_path(): string {
		/**
		 * Filter the Auth0 redirect path.
		 *
		 * @param string $path Path on the WP site Auth0 should send the browser to after login.
		 */
		return (string) apply_filters( 'naviga_auth0_redirect_path', '/auth0-redirect/' );
	}

	/**
	 * Name of the cookie used to detect a signed-in session at first paint.
	 * Engage drops `auth0_sub` after a successful Universal Login.
	 */
	private function get_session_cookie_name(): string {
		/**
		 * Filter the session cookie name used by the head pre-paint script.
		 *
		 * @param string $name Cookie name.
		 */
		return (string) apply_filters( 'naviga_session_cookie', 'auth0_sub' );
	}

	/**
	 * The article ID Engage should attribute the current pageview to.
	 *
	 * Returns null on non-article pages so Engage skips article identification
	 * there. Engage also has URL-pattern rules in admin; articleIdProvider
	 * just guarantees the canonical id when we know it — stable across slug
	 * edits and URL variations.
	 */
	private function get_article_id(): ?string {
		if ( ! is_singular( 'post' ) ) {
			return null;
		}

		$post_id = get_the_ID();

		return $post_id ? (string) $post_id : null;
	}

	/**
	 * Paywall level for the current pageview, emitted as `window.pageTag`.
	 *
	 * Engage's meter rules use a "JS Var" qualifier that reads `window.pageTag`.
	 * Without it, no metered rule matches and every pageview falls through to
	 * the Free bucket — meter never counts and the paywall never fires.
	 *
	 * Default behaviour: single posts → 'metered', everything else → null
	 * (no tag emitted, so home / archives / category pages stay Free).
	 *
	 * Valid values: 'metered', 'premium_locked', 'registration_locked',
	 * 'not_metered'. Override per post via the `naviga_page_tag` filter.
	 */
	private function get_page_tag(): ?string {
		$default = is_singular( 'post' ) ? 'metered' : null;

		/**
		 * Filter the pageTag value for the current pageview.
		 *
		 * @param string|null $page_tag One of metered / premium_locked / registration_locked / not_metered, or null to skip.
		 */
		$page_tag = apply_filters( 'naviga_page_tag', $default );

		return is_string( $page_tag ) && '' !== $page_tag ? $page_tag : null;
	}
}
