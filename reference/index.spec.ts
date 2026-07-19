import { NavigaAuth0Adapter, PaywallLevel } from '.'
import { IConfiguration } from '../../../../domain/conf'

interface IWindow extends Window {
	MG2Loader: any // Naviga plugin loader
	pageTag: string
}

declare let window: IWindow

window.MG2Loader = {
	init: jest.fn()
}

const testPageData = {
	identity: {
		auth0: {
			clientId: 'test-auth0-client-id',
			domain: 'https://test.auth0.com'
		},
		naviga: {
			debug: false,
			engage: {
				clientCode: 'test-client',
				configCode: 'testStage',
				siteCode: 'test-site'
			},
			environment: 'stage',
			fingerprint: {
				version: 'test-version'
			},
			g2Insights: {
				collectors: ['connext'],
				containerId: 'test-container-id',
				tagManager: 'GTM',
				version: 'test-version'
			}
		}
	}
} as IConfiguration

describe('NavigaAuth0Adapter', () => {
	afterEach(() => {
		jest.clearAllMocks()
	})

	describe('#init', () => {
		/**
		 * Test if Naviga can initialize with full identity page data
		 */
		it('should initialize Naviga', () => {
			const navigaAuth0Adapter = new NavigaAuth0Adapter(testPageData)
			const mg2LoaderInitSpy = jest.spyOn(window.MG2Loader, 'init')

			navigaAuth0Adapter.init()

			expect(mg2LoaderInitSpy).toHaveBeenCalledWith({
				plugins: [
					{
						initOptions: {
							environment: 'stage',
							version: 'test-version'
						},
						name: 'FP'
					},
					{
						initOptions: {
							collectors: ['connext'],
							containerId: 'test-container-id',
							tagManager: 'GTM',
							version: 'test-version'
						},
						name: 'DL'
					},
					{
						initOptions: {
							authSettings: {
								client_id: 'test-auth0-client-id',
								domain: 'https://test.auth0.com',
								redirect_uri: `${location.origin}/auth0-redirect/`
							},
							clientCode: 'test-client',
							configCode: 'testStage',
							debug: false,
							environment: 'stage',
							publicEventHandlers: {
								onInit: expect.any(Function)
							},
							siteCode: 'test-site'
						},
						name: 'NXT'
					}
				]
			})
		})

		/**
		 * Test if Naviga can initialize with empty auth0 and naviga keys
		 */
		it('should initialize with default values', () => {
			const testEmptyObjectPageData = {
				identity: {
					auth0: {},
					naviga: {}
				}
			} as IConfiguration

			const navigaAuth0Adapter = new NavigaAuth0Adapter(testEmptyObjectPageData)
			const mg2LoaderInitSpy = jest.spyOn(window.MG2Loader, 'init')

			navigaAuth0Adapter.init()

			expect(mg2LoaderInitSpy).toHaveBeenCalledWith({
				plugins: [
					{
						initOptions: {
							environment: '',
							version: ''
						},
						name: 'FP'
					},
					{
						initOptions: {
							collectors: [],
							containerId: '',
							tagManager: '',
							version: ''
						},
						name: 'DL'
					},
					{
						initOptions: {
							authSettings: {
								client_id: '',
								domain: '',
								redirect_uri: `${location.origin}/auth0-redirect/`
							},
							clientCode: '',
							configCode: '',
							debug: false,
							environment: '',
							publicEventHandlers: {
								onInit: expect.any(Function)
							},
							siteCode: ''
						},
						name: 'NXT'
					}
				]
			})
		})

		/**
		 * Test if Naviga script is not found, the init function does not run
		 */
		it('should not initalize when Naviga plugin loader is missing', () => {
			const navigaAuth0Adapter = new NavigaAuth0Adapter(testPageData)
			const mg2LoaderInitSpy = jest.spyOn(window.MG2Loader, 'init')

			delete window.MG2Loader // Remove Naviga plugin loader

			navigaAuth0Adapter.init()
			expect(mg2LoaderInitSpy).not.toHaveBeenCalled()
		})
	})

	describe('#handleOninitEvent', () => {
		/**
		 * Test that sign in loader is gone after Naviga Engage is initalized
		 */
		it('should remove sign in loader', () => {
			document.body.innerHTML = '<div class="sso-btns"><span class="sign-in-spinner"></span></div>'
			NavigaAuth0Adapter.handleOnInitEvent()

			const ssoBtns = document.querySelector('.sso-btns')
			expect(ssoBtns.children.length).toBe(0) // no children elements including the sign in spinner span tag
		})
	})

	describe('#hasSession', () => {
		/**
		 * Test to check if session is found
		 */
		it('should return ture when auth0_sub cookie is found', () => {
			document.cookie = 'auth0_sub=test-user;'

			const navigaAuth0Adapter = new NavigaAuth0Adapter(testPageData)
			expect(navigaAuth0Adapter.hasSession()).toBeTruthy()

			document.cookie = 'auth0_sub=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;' // delete cookie
		})

		/**
		 * Test to check if there are no sessions found
		 */
		it('should return false when auth0_sub cookie is missing', () => {
			document.cookie = 'auth0_sub=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;' // delete cookie

			const navigaAuth0Adapter = new NavigaAuth0Adapter(testPageData)
			expect(navigaAuth0Adapter.hasSession()).toBeFalsy()
		})
	})

	describe('#setPaywallLevel', () => {
		/**
		 * Test if premium article tag is added when isPremium is set to true
		 */
		it('should set premium article page tag', () => {
			const premiumArticleTestPageData = {
				...testPageData,
				page: {
					isPaywallWhitelisted: false,
					isPremium: true,
					isRegistration: false,
				}
			} as IConfiguration

			const navigaAuth0Adapter = new NavigaAuth0Adapter(premiumArticleTestPageData)
			navigaAuth0Adapter.setPaywallLevel()
			expect(window.pageTag).toBe(PaywallLevel.PREMIUM_LOCKED)
		})

		/**
		 * Test if registration only article tag is added when isRegistration is set to true
		 */
		it('should set registration only article page tag', () => {
			const registrationArticleTestPageData = {
				...testPageData,
				page: {
					isPaywallWhitelisted: false,
					isPremium: false,
					isRegistration: true,
				}
			} as IConfiguration

			const navigaAuth0Adapter = new NavigaAuth0Adapter(registrationArticleTestPageData)
			navigaAuth0Adapter.setPaywallLevel()
			expect(window.pageTag).toBe(PaywallLevel.REGISTRATION_LOCKED)
		})

		/**
		 * Test if non-metered tag is added when isPaywallWhitelisted is set to true
		 */
		it('should set not metered page tag', () => {
			const notMeteredTestPageData = {
				...testPageData,
				page: {
					isPaywallWhitelisted: true,
					isPremium: false,
					isRegistration: false,
				}
			} as IConfiguration

			const navigaAuth0Adapter = new NavigaAuth0Adapter(notMeteredTestPageData)
			navigaAuth0Adapter.setPaywallLevel()
			expect(window.pageTag).toBe(PaywallLevel.NOT_METERED)
		})

		/**
		 * Test if metered tag is added when isPaywallWhitelisted, isPremium and isRegistration are all false
		 */
		it('should set metered page tag', () => {
			const notMeteredTestPageData = {
				...testPageData,
				page: {
					isPaywallWhitelisted: false,
					isPremium: false,
					isRegistration: false,
				}
			} as IConfiguration

			const navigaAuth0Adapter = new NavigaAuth0Adapter(notMeteredTestPageData)
			navigaAuth0Adapter.setPaywallLevel()
			expect(window.pageTag).toBe(PaywallLevel.METERED)
		})
	})
})
