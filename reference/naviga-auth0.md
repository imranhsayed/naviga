# Naviga Auth0 Adapter

## Supported Vendors

- **Auth0:** ([docs](https://auth0.com/docs/get-started)) SSO provider. Uses universal login experience
- **Naviga:** ([docs](https://docs.navigaglobal.com/engage/-MGi9-KKLwnWfoD36Ot6/)) Paywall provider.

## Loader Script

Loads Naviga Engage on to the page. This script should be loaded before the adapter is initialized.

**Note:** The Auth0 script is already included. There's no need to load Auth0 separately.

```
<!-- Dev and stage environment -->
<script type="type/javascript" src="https://cdn.q0losid.com/<environment>/<version>/loader.min.js"></script>
```

## Configuration

Refer to the top-level [schema](../page/schema.json).

```
<IConfiguration> {
    ...
    identity: <IIdentityConfiguration> {
        sso: <IdentityProviderConfig> {
            vendor: "naviga_auth0"
        },
        auth0: <IdentityAuth0Config> {
            clientId: <string>,
            domain: <string>
        },
        naviga: <IdentityNavigaConfig>{
            debug: <boolean>,
            environment: <string>, // Value is either stage or prod
            engage: {
                clientCode: <string>,
                configCode: <string>,
                siteCode: <string>
            },
            fingerprint: {
                version: <string>
            },
            g2Insights: {
                collectors: <string[]>,
                containerId: <string>.
                tagManager: <string>,
                version: <string>
            }
        }
    },
    ...
}
```
