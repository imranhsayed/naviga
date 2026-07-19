<?php
/**
 * Singleton trait.
 *
 * @package Naviga
 */

namespace Naviga\Traits;

trait Singleton {

	/**
	 * Protected constructor — subclasses override to hook actions/filters.
	 */
	protected function __construct() {
	}

	final protected function __clone() {
	}

	/**
	 * @var object[]
	 */
	private static array $instances = [];

	/**
	 * Get the singleton instance for the called class.
	 */
	final public static function get_instance(): object {
		$called_class = get_called_class();

		if ( ! isset( self::$instances[ $called_class ] ) ) {
			self::$instances[ $called_class ] = new $called_class();
		}

		return self::$instances[ $called_class ];
	}
}
