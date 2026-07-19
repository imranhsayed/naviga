import { IdentityService } from '.'
import { AnalyticsConfiguration } from '../../domain/analytics/analytics-configuration'
import { AdsConfiguration } from '../../domain/conf/ads'
import { IdentityConfiguration } from '../../domain/conf/identity'
import { PageConfiguration } from '../../domain/conf/page'
import { Utils } from '../../utils/common'
import { DOMUtils } from '../../utils/dom'
import { GlobalStore } from '../../utils/storage/global'
import { Store } from '../../utils/storage/keys'
import { LocalStore } from '../../utils/storage/local'
import { IdentityEvent } from '../common/events/identity'
import { IProfile } from '../common/profile'
import { IProviderConfig } from '../common/provider-config'
import {
    IIdentityServiceAdapter,
    ISubscriberProviderConfig,
    ISubscriberServiceAdapter
} from './adapters/adapter'
import { LoginRadiusAdapter } from './adapters/loginradius'
import { NavigaAuth0Adapter } from './adapters/naviga-auth0'
import { PianoLoginRadiusSubscriberService } from './adapters/piano/piano-login-radius'
import { Viafoura } from './adapters/viafoura'
import { IdentityFactory } from './factory'

interface IWindow extends Window {
    location: any
    LoginRadiusV2: any
}

declare let window: IWindow

const email = 'test@email.com'
// const getAccess = Promise.resolve([])
// const ssoCreds = { account: 'test sso account' } as IIdentityProviderConfig
const subCreds = {account: 'test subscriber account'} as ISubscriberProviderConfig
// const creds = {
//     sso: ssoCreds,
//     subscriber: subCreds,
// }

class TestIdentityServiceAdapter implements IIdentityServiceAdapter {
    public enable = jest.fn()
    public fetch = jest.fn()
    public hasSession = jest.fn()
    public registerInitHandler = jest.fn()
    public signIn = jest.fn()
    public signOut = jest.fn()
    public update = jest.fn()
    public removeCommentWidgetsAdUI = jest.fn()
    public getAccessToken = jest.fn()
    public initializeEmailValidationWidget = jest.fn()
}

// tslint:disable-next-line:max-classes-per-file
class TestSubscriberAdapter implements ISubscriberServiceAdapter {
    public getConversions = jest.fn()
    public getAccess = jest.fn()
    public registerForOneDigital = jest.fn()
    public closeCheckoutModal = jest.fn()
    public showCheckoutModal = jest.fn()
    public showPaywall = jest.fn()
    public showOffer = jest.fn()
}

jest.mock('./adapters/viafoura')

const conf = {
    ads: {} as AdsConfiguration,
    analytics: {} as AnalyticsConfiguration,
    identity: {
        sso: {
            account: 'test-account',
            loginradius: { appName: ''},
            page: {
                siteName: 'nationalpost',
                type: 'index'
            },
            vendor: 'janrain'
        } as IProviderConfig,
        subscriber: {} as IProviderConfig,
    } as IdentityConfiguration,
    page: {
        klangoo: {sensitiveContent: {}}
    } as PageConfiguration
}

const mockIdentityProvider = new TestIdentityServiceAdapter()
const mockPiano = new TestSubscriberAdapter()

jest.mock('../../utils/storage/global')
jest.mock('../../utils/storage/local')

GlobalStore.get = jest.fn(() => Promise.resolve(undefined))

// tslint:disable no-magic-numbers
// tslint:disable-next-line: no-big-function
describe('services/identity/index.ts', () => {
    // TO-DO Fix this typing
    let getGlobal: any // #jest.Mock<Promise<unknown>, [Store, number?]>

    beforeEach(() => {
        jest.clearAllMocks()
        getGlobal = jest.spyOn(GlobalStore, 'get').mockImplementation(async () => Promise.resolve(undefined))
        jest.spyOn(GlobalStore, 'set').mockImplementation(async () => Promise.resolve(undefined))
    })

    afterEach(() => {
        document.body.innerHTML = ''
    })

    it('should fetch profile from global and local stores', () => {
        const service = new IdentityService()
        const getLocal = jest.spyOn(LocalStore, 'get')
        expect(service).toBeDefined()
        expect(getGlobal).toHaveBeenCalledWith(Store.ID)
        expect(getLocal).toHaveBeenCalledWith(Store.ID)
    })

    it('should update from global store if same user (email)', async () => {
        const profileGlobal = {
            ageOfMajority: true,
            email,
            id: 'test',
        } as IProfile
        const profileLocal = {
            email,
            subscriptions: [
                {
                    id: 'test-sub',
                    start: new Date().getTime(),
                },
            ],
        } as IProfile

        jest.spyOn(GlobalStore, 'get').mockImplementationOnce(async () => profileGlobal)
        jest.spyOn(LocalStore, 'get').mockImplementationOnce(() => profileLocal)

        const service = new IdentityService()

        // before update from global store
        expect(service.profile.ageOfMajority).toBeFalsy()
        expect(service.profile.email).toEqual(email)
        expect(service.profile.subscriptions).toEqual(profileLocal.subscriptions)

        await GlobalStore.get(Store.ID)

        expect(service.profile.ageOfMajority).toEqual(profileGlobal.ageOfMajority)
        expect(service.profile.email).toEqual(email)
        expect(service.profile.id).toEqual(profileGlobal.id)
        expect(service.profile.subscriptions).toEqual(profileLocal.subscriptions)
    })

    it('should not update from global store if different user (email)', async () => {
        const profileGlobal = {
            email,
            id: 'test',
            subscriptions: [
                {
                    id: 'test-sub',
                    start: new Date().getTime(),
                },
            ],
        } as IProfile
        const globalPromise = Promise.resolve(profileGlobal)
        jest.spyOn(LocalStore, 'get')
        jest.spyOn(GlobalStore, 'get').mockImplementationOnce(async () => globalPromise)
        const service = new IdentityService()
        await globalPromise
        expect(service.profile.email).toBeUndefined()
        expect(service.profile.id).not.toEqual(profileGlobal.id)
        expect(service.profile.subscriptions).toBeUndefined()
    })

    it('should dispatch identity profile init event', async () => {
        const service = new IdentityService()
        const update = jest.spyOn(service, 'update')
        document.dispatchEvent(Utils.event(IdentityEvent.IDENTITY_PROFILE_INIT, {email: undefined}))
        expect(update).toHaveBeenCalled()
    })
})

describe('services/identity/factory.ts', () => {
    it('should take a conf parameter and return an identity service adapter based on the vendor', async () => {
        window.LoginRadiusV2 = jest.fn()
        // loginradius adapter
        conf.identity.sso.vendor = 'loginradius'
        expect(await IdentityFactory.getIdentityInstance(conf)).toBeInstanceOf(LoginRadiusAdapter)

        // Naviga Auth0 adapter
        conf.identity.sso.vendor = 'naviga_auth0'
        expect(await IdentityFactory.getIdentityInstance(conf)).toBeInstanceOf(NavigaAuth0Adapter)
    })

    it('should take a conf parameter and return a subscription service adapter', async () => {
        conf.identity.sso.vendor = 'loginradius'
        conf.identity.logo = { default: '/'}
        expect(await IdentityFactory.getSubscriberInstance(conf)).toBeInstanceOf(PianoLoginRadiusSubscriberService)
    })
    it('should return undefined if subscriber property does not exist on conf.identity', async () => {
        conf.identity.subscriber = undefined
        expect(await IdentityFactory.getSubscriberInstance(conf)).toBeUndefined()
    })
    it('should return undefined if there is no identity key', async () => {
        expect(await IdentityFactory.getIdentityInstance({})).toBeUndefined()
        expect(await IdentityFactory.getSubscriberInstance({})).toBeUndefined()
    })
})

describe('#initialize', () => {
    it('should register listeners and initialize adapter', async () => {
        document.addEventListener = jest.fn(document.addEventListener)
        const service = new IdentityService()
        service.initialize = jest.fn(service.initialize)
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        expect(document.addEventListener).toHaveBeenCalledTimes(7)
        expect(service.initialize).toHaveBeenCalledTimes(1)
    })
    it('should function properly without subscriber and comment providers, or sso credentials', async () => {
        document.addEventListener = jest.fn(document.addEventListener)
        const service = new IdentityService()
        service.initialize = jest.fn(service.initialize)
        const testConf = {...conf}
        delete testConf.identity.sso
        await service.initialize(testConf, mockIdentityProvider)
        expect(service.initialize).toHaveBeenCalledTimes(1)
    })
    it('should dispatch identity change event', async () => {
        const service = new IdentityService()
        const update = jest.spyOn(service, 'update')
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        document.dispatchEvent(Utils.event(IdentityEvent.IDENTITY_CHANGE, {email: undefined}))
        expect(update).toHaveBeenCalled()
    })
})

describe('#update', () => {
    it('shouldnt dispatch event if specified', async () => {
        const listener = jest.fn()
        const service = new IdentityService()

        document.addEventListener(IdentityEvent.IDENTITY_CHANGE, listener)
        await service.update({email: undefined} as IProfile)
        expect(listener).toHaveBeenCalledTimes(0)
        expect(service.profile.email).toBeUndefined()
        jest.clearAllMocks()
        document.body.innerHTML = ''
    })

    it('should update DOM', async () => {
        const name = 'test name'
        const service = new IdentityService()
        document.body.innerHTML = `<div ${IdentityService.DOM.attrs.name}></div>`

        // change occurs here...
        await service.update({name, email, subscriptions: []} as IProfile)
        await service.updateUI()
        // .. but awaiting another update since dependent promises aren't exposed
        await service.update({id: 'changed'} as IProfile)
        expect(document.querySelector(`[${IdentityService.DOM.attrs.name}]`).innerHTML).toEqual(name)
        document.body.innerHTML = ''
        jest.clearAllMocks()
    })

    it('should enable sign-on link when modal ready event fired and remove loader effect', async () => {
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        const signInEl: Element = document.createElement('div')
        const loaderDiv: Element = document.createElement('div')

        DOMUtils.addClass(loaderDiv, 'signInLoader')
        signInEl.appendChild(loaderDiv)
        signInEl.setAttribute(IdentityService.DOM.attrs.signIn, '')
        signInEl.setAttribute('style', 'visibility: hidden')
        signInEl.setAttribute('aria-disabled', 'true')

        document.body.appendChild(signInEl)
        await service.loginModalReady()
        expect(signInEl.hasAttribute(DOMUtils.attrs.hidden)).toBeFalsy()
        expect(document.getElementsByClassName('signInLoader').length).toBeFalsy()
        expect(signInEl.getAttribute('aria-disabled')).toEqual('false')
        document.body.innerHTML=''
        jest.clearAllMocks()
    })

    it('should listen for clicks on sign in/out elements', async () => {
        const viafoura = new Viafoura()
        viafoura.doWidgetSignout = jest.fn(()=>Promise.resolve())
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        const signIn = document.createElement('div')
        const signOut = document.createElement('div')
        const signUp = document.createElement('div')
        signIn.setAttribute(IdentityService.DOM.attrs.signIn, '')
        signOut.setAttribute(IdentityService.DOM.attrs.signOut, '')

        document.body.appendChild(signIn)
        document.body.appendChild(signOut)
        document.body.appendChild(signUp)

        await service.loginModalReady()

        // should ignore clicks on other elements
        document.body.click()
        expect(mockIdentityProvider.signIn).not.toHaveBeenCalled()
        expect(mockIdentityProvider.signOut).not.toHaveBeenCalled()

        signIn.click()
        expect(mockIdentityProvider.signIn).toHaveBeenCalled()

        signOut.click()
        expect(mockIdentityProvider.signOut).toHaveBeenCalled()

        document.body.innerHTML=''
        try {
            await service.loginModalReady()
        } catch(e) {
            console.log(e)}
        jest.clearAllMocks()
    })

    it('should remove register counter alert if signed in', async () => {
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())

        const subscriberAlert = document.createElement('div')
        subscriberAlert.className = 'tp-container-inner'

        document.body.append(subscriberAlert)
        document.body.classList.add('register-counter--visible')

        await service.update({email} as IProfile)
        await service.updateUI()

        expect(document.body.classList.contains('register-counter--visible')).toBeFalsy()
        expect(document.body.querySelector('.tp-container-inner')).toBeFalsy()
        document.body.innerHTML=''
    })

    it('should remove register hard gate if signed in', async () => {
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())

        document.body.classList.add('register-modal--visible')

        await service.update({email} as IProfile)
        await service.updateUI()
        expect(mockPiano.closeCheckoutModal).toBeCalledTimes(1)
        expect(document.body.classList.contains('register-modal--visible')).toBeFalsy()
        document.body.innerHTML=''
        jest.clearAllMocks()
    })

    it('should remove ads and article counter alert for ad light users', async () => {
        const viafoura = new Viafoura()
        viafoura.removeCommentWidgetsAdUI = jest.fn(viafoura.removeCommentWidgetsAdUI)
        const service = new IdentityService()
        conf.identity.sso = undefined
        await service.initialize(conf, mockIdentityProvider, mockPiano, viafoura)

        const ad = document.createElement('div')
        const adCont1 = document.createElement('div')
        const adCont2 = document.createElement('div')
        adCont2.append(ad)
        adCont2.append(ad)
        adCont1.append(adCont2)
        ad.className = 'ad__container'
        const subscriberAlert = document.createElement('div')
        subscriberAlert.className = 'tp-container-inner'

        const storySection = document.createElement('div')
        const emptyP = document.createElement('p')
        const usedP = document.createElement('p')
        storySection.classList.add('article-content__content-group', 'article-content__content-group--story')
        emptyP.className = 'empty-p'
        usedP.innerHTML = 'Lorem ipsum'
        storySection.append(emptyP)
        storySection.append(usedP)

        document.body.append(adCont1)
        document.body.append(subscriberAlert)
        document.body.append(storySection)
        document.body.classList.add('article-counter--visible')

        await service.update({email, adLight: true, adLightDisabled: false} as IProfile)
        await service.updateUI()

        // Wait for requestAnimationFrame to complete
        await new Promise((resolve) => requestAnimationFrame(resolve))

        // should remove ads
        expect(document.body.querySelector('.ad__container')).toBeFalsy()

        // should remove article counter alert
        expect(document.body.classList.contains('article-counter--visible')).toBeFalsy()
        expect(document.body.querySelector('.tp-container-inner')).toBeFalsy()

        // should remove empty p tag at top of story section
        expect(document.body.querySelector('.empty-p')).toBeFalsy()

        expect(viafoura.removeCommentWidgetsAdUI).toHaveBeenCalled()
        document.body.innerHTML=''
    })
})

describe('#subscribed', () => {
    it('should return false if there are no subscriptions', async () => {
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        service.profile.subscriptions = []
        expect(service.subscribed()).toBeFalsy()
    })
})

describe('#subscribeButtons', () => {
    afterEach(() => {
        jest.clearAllMocks()
    })

    it('should show checkout modal', async () => {
        // tslint:disable-next-line: max-line-length
        document.body.innerHTML = '<button class="button" type="button" data-id-offer="offerId" data-id-term="termId"></button>'
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        await service.update({email} as IProfile)
        const button = document.querySelector('.button') as HTMLButtonElement
        button.click()
        expect(mockPiano.showCheckoutModal).toHaveBeenCalledWith('offerId', 'termId', button)
    })

    it('should NOT show checkout modal if there is no offer id', async () => {
        // tslint:disable-next-line: max-line-length
        document.body.innerHTML = '<button class="button" type="button" data-id-term="termId"></button>'
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        await service.update({email} as IProfile)
        const button = document.querySelector('.button') as HTMLButtonElement
        button.click()
        expect(mockPiano.showCheckoutModal).not.toHaveBeenCalled()
    })

    it('should NOT show checkout modal if there is no term id', async () => {
        // tslint:disable-next-line: max-line-length
        document.body.innerHTML = '<button class="button" type="button" data-id-offer="offerId"></button>'
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        await service.update({email} as IProfile)
        const button = document.querySelector('.button') as HTMLButtonElement
        button.click()
        expect(mockPiano.showCheckoutModal).not.toHaveBeenCalled()
    })
})

describe('#activate-button', () => {
    location.assign = jest.fn()

    it('should redirect to already activated page', async () => {
        document.body.innerHTML = '<button class="button" data-id-activate-button></button>'
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        service.profile.printSubscriber = true

        const linkEl = document.querySelector('.button') as HTMLAnchorElement
        linkEl.click()
        expect(location.assign).toBeCalledWith('/already-activated/')
    })

    it('should redirect to verify address page', async () => {
        const url = '/verify-delivery-address/'
        document.body.innerHTML = '<button class="button" data-id-activate-button></button>'
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        await service.update({email} as IProfile)
        const linkEl = document.querySelector('.button') as HTMLAnchorElement
        linkEl.click()
        expect(location.assign).toBeCalledWith(url)
    })

    it('should redirect to register page', async () => {
        const url = '/verify-delivery-address/'
        document.body.innerHTML = '<button class="button" data-id-activate-button></button>'
        const service = new IdentityService()
        await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
        const linkEl = document.querySelector('.button') as HTMLAnchorElement
        linkEl.click()
        expect(sessionStorage.getItem(Store.ACTIVATE_BUTTON)).toBe('true')
        expect(sessionStorage.getItem(Store.REDIRECT_URL)).toBe(`${location.origin}${url}`)
        expect(location.assign).toBeCalledWith('/register/')
    })
})

describe('#updatePrintSubscriber', () => {
    it('should set print subscriber to true in profile', async () => {
        const printSubscriberConf = {...conf}
        printSubscriberConf.identity.subscriber = {
            activateTermId: 'test-print'
        }
        const service = new IdentityService()
        await service.initialize(printSubscriberConf, mockIdentityProvider, mockPiano, new Viafoura())
        service.profile.conversions = ['test-print']
        service.updatePrintSubscriber()
        expect(service.profile.printSubscriber).toBeTruthy()
    })

    it('should set print subscriber to false in profile', async () => {
        const printSubscriberConf = {...conf}
        printSubscriberConf.identity.subscriber = {
            activateTermId: 'test-print'
        }
        const service = new IdentityService()
        await service.initialize(printSubscriberConf, mockIdentityProvider, mockPiano, new Viafoura())
        service.profile.conversions = ['register-term']
        service.updatePrintSubscriber()
        expect(service.profile.printSubscriber).toBeFalsy()
    })
})

it('should return false if there is a default access (registrant) term with the same account id', async () => {
    const service = new IdentityService()
    await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
    service.profile.subscriptions = [
        {
            aid: 'test subscriber account',
            id: 'registrant term resource id',
            start: new Date().getTime()
        }
    ]
    expect(service.subscribed()).toBeFalsy()
})

it('should return false if there is a default access (registrant) term with a different account id', async () => {
    const service = new IdentityService()
    await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
    service.profile.subscriptions = [
        {
            aid: 'another test subscriber account',
            id: 'registrant term resource id',
            start: new Date().getTime()
        }
    ]
    expect(service.subscribed()).toBeFalsy()
})

it('should call getAccess() from the subscriber service', async () => {
    const oneDigitalSubCred: ISubscriberProviderConfig = {
        ...subCreds,
        registrantResId: 'registrant term resource id',
        registrantTermId: 'testTerm'
    }
    const service = new IdentityService()
    conf.identity.subscriber = oneDigitalSubCred
    service.profile.email = 'test-email'
    service.profile.subscriptions = undefined
    mockPiano.getAccess = jest.fn()
    await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
    expect(mockPiano.getAccess).toHaveBeenCalled()
    jest.clearAllMocks()
    delete conf.identity.subscriber
})

it('should not get subscriptions from the subscriber service if there are no subscriptions', async () => {
    const service = new IdentityService()
    if (conf.identity.subscriber) {
        delete conf.identity.subscriber
    }

    service.profile.email = 'test-email'
    mockPiano.getConversions = jest.fn(() => Promise.resolve('test-term'))
    await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
    mockPiano.getAccess = jest.fn()
    await service.update(service.profile)
    expect(service.profile.subscriptions).toBeUndefined()

    jest.clearAllMocks()
    delete conf.identity.subscriber
})

it('should return false if there is a subscription term with a different account id', async () => {
    const service = new IdentityService()
    await service.initialize(conf, mockIdentityProvider, mockPiano, new Viafoura())
    service.profile.subscriptions = [
        {
            aid: 'another test subscriber account',
            id: 'subscription term resource id',
            start: new Date().getTime()
        }
    ]
    expect(service.subscribed()).toBeFalsy()
})

it('should redirect to sign in page', async () => {
    window.location.assign = jest.fn()
    // tslint:disable-next-line: max-line-length
    document.body.innerHTML = '<button class="button" type="button" data-id-login-redirect="/author/test/newsletters/">Sign up</button>'
    const button = document.querySelector('.button') as HTMLButtonElement
    button.click()
    expect(mockIdentityProvider.signIn).toBeCalled()
})

it('should redirect to sign in page', async () => {
    window.location.assign = jest.fn()
    // tslint:disable-next-line: max-line-length
    document.body.innerHTML = '<button class="button" type="button" data-id-login-redirect="https://nationalpost/author/test1/newsletters/">Sign up</button>'
    const button = document.querySelector('.button') as HTMLButtonElement
    button.click()
    expect(mockIdentityProvider.signIn).toBeCalled()
})

it('should redirect to target link', async () => {
    window.location.assign = jest.fn()
    localStorage.setItem(Store.LR_TOKEN_KEY, 'testKey')
    // tslint:disable-next-line: max-line-length
    document.body.innerHTML = `<button class="button1" type="button" data-id-login-redirect="/newsletters/">Sign up</button>
        <button class="button2" type="button" data-id-login-redirect="/author/test/newsletters/">Sign up</button>`
    const button1 = document.querySelector('.button1') as HTMLButtonElement
    const button2 = document.querySelector('.button2') as HTMLButtonElement
    button1.click()
    expect(location.assign).toBeCalledWith(`${location.origin}/newsletters/`)
    button2.click()
    expect(location.assign).toBeCalledWith(`${location.origin}/author/test/newsletters/`)
})

it('should redirect to target absolute link', async () => {
    window.location.assign = jest.fn()
    localStorage.setItem(Store.LR_TOKEN_KEY, 'testKey')
    // tslint:disable-next-line: max-line-length
    document.body.innerHTML = `<button class="button1" type="button" data-id-login-redirect="http://nationalpost/author/test3/newsletters/">Sign up</button>`
    const button1 = document.querySelector('.button1') as HTMLButtonElement
    button1.click()
    expect(location.assign).toBeCalledWith(`http://nationalpost/author/test3/newsletters/`)
})

it('should not redirect', async () => {
    window.location.assign = jest.fn()
    // tslint:disable-next-line: max-line-length
    document.body.innerHTML = `<button class="button1" type="button" data-id-login-redirect="/newsletters/">Sign up</button>
        <button class="button2" type="button" data-id-login-redirect="/author/test/newsletters/">Sign up</button>
        <button class="button3" type="button">Sign up</button>`
    const button3 = document.querySelector('.button3') as HTMLButtonElement
    button3.click()
    expect(location.assign).not.toBeCalled()
})
