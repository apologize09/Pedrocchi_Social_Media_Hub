import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import { isCreatorIntelAvailable } from '@/app/services'
import { Button } from '@/components/ui/button'
import {
  fetchPlatformOauthSettings,
  savePlatformOauthSettings,
  type PlatformOauthSettingsStatus,
} from '@/infrastructure/repositories/createHttpRepositories'
import { useLocale } from '@/i18n/useLocale'

type ProviderKey = 'google' | 'meta' | 'tiktok'

const PROVIDERS: ProviderKey[] = ['google', 'meta', 'tiktok']

export function PlatformOauthSettingsPanel() {
  const { t } = useLocale()
  const intelAvailable = isCreatorIntelAvailable()
  const [status, setStatus] = useState<PlatformOauthSettingsStatus | null>(null)
  const [googleClientId, setGoogleClientId] = useState('')
  const [googleClientSecret, setGoogleClientSecret] = useState('')
  const [metaClientId, setMetaClientId] = useState('')
  const [metaClientSecret, setMetaClientSecret] = useState('')
  const [tiktokClientId, setTiktokClientId] = useState('')
  const [tiktokClientSecret, setTiktokClientSecret] = useState('')
  const [youtubeApiKey, setYoutubeApiKey] = useState('')
  const [tokenEncryptionKey, setTokenEncryptionKey] = useState('')
  const [oauthRedirectUri, setOauthRedirectUri] = useState('')
  const [oauthSuccessRedirect, setOauthSuccessRedirect] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!intelAvailable) return
    // Settings load from the local API; secrets are never returned.
    void fetchPlatformOauthSettings()
      .then((next) => {
        setStatus(next)
        setGoogleClientId(next.google.clientId ?? '')
        setMetaClientId(next.meta.clientId ?? '')
        setTiktokClientId(next.tiktok.clientId ?? '')
        setOauthRedirectUri(next.oauthRedirectUri)
        setOauthSuccessRedirect(next.oauthSuccessRedirect)
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : t.settings.oauthLoadFailed
        setError(
          /not found|404/i.test(message) ? t.settings.oauthApiOutdated : message || t.settings.oauthLoadFailed,
        )
      })
  }, [intelAvailable, t.settings.oauthApiOutdated, t.settings.oauthLoadFailed])

  async function copyRedirectUri() {
    try {
      await navigator.clipboard.writeText(oauthRedirectUri)
      setMessage(t.settings.oauthCopied)
      setError(null)
    } catch {
      setError(t.settings.oauthCopyFailed)
    }
  }

  async function handleSave(generateVaultKey = false) {
    if (generateVaultKey && status?.vaultConfigured && !window.confirm(t.settings.oauthRotateVaultConfirm)) {
      return
    }
    setBusy(true)
    setError(null)
    setMessage(null)
    try {
      const next = await savePlatformOauthSettings({
        youtubeApiKey,
        googleClientId,
        googleClientSecret,
        metaClientId,
        metaClientSecret,
        tiktokClientId,
        tiktokClientSecret,
        tokenEncryptionKey,
        generateVaultKey,
        confirmRotateVault: generateVaultKey,
        oauthRedirectUri,
        oauthSuccessRedirect,
      })
      setStatus(next)
      setGoogleClientId(next.google.clientId ?? '')
      setMetaClientId(next.meta.clientId ?? '')
      setTiktokClientId(next.tiktok.clientId ?? '')
      setOauthRedirectUri(next.oauthRedirectUri)
      setOauthSuccessRedirect(next.oauthSuccessRedirect)
      setGoogleClientSecret('')
      setMetaClientSecret('')
      setTiktokClientSecret('')
      setYoutubeApiKey('')
      setTokenEncryptionKey('')
      setMessage(t.settings.oauthSaved)
    } catch (err) {
      const message = err instanceof Error ? err.message : t.settings.oauthSaveFailed
      setError(
        /not found|404/i.test(message) ? t.settings.oauthApiOutdated : message || t.settings.oauthSaveFailed,
      )
    } finally {
      setBusy(false)
    }
  }

  const providerFields: Record<
    ProviderKey,
    {
      clientId: string
      secret: string
      setClientId: (value: string) => void
      setSecret: (value: string) => void
    }
  > = {
    google: {
      clientId: googleClientId,
      secret: googleClientSecret,
      setClientId: setGoogleClientId,
      setSecret: setGoogleClientSecret,
    },
    meta: {
      clientId: metaClientId,
      secret: metaClientSecret,
      setClientId: setMetaClientId,
      setSecret: setMetaClientSecret,
    },
    tiktok: {
      clientId: tiktokClientId,
      secret: tiktokClientSecret,
      setClientId: setTiktokClientId,
      setSecret: setTiktokClientSecret,
    },
  }

  return (
    <div className="rounded-[var(--radius)] border border-border bg-surface p-5">
      <h3 className="text-sm font-semibold text-foreground">{t.settings.oauthSection}</h3>
      <p className="mt-2 text-sm text-muted-foreground">{t.settings.oauthHint}</p>
      {!intelAvailable ? (
        <p className="mt-3 text-sm text-muted-foreground">{t.settings.oauthDexieNotice}</p>
      ) : (
        <div className="mt-4 space-y-5">
          <div className="rounded border border-border/70 p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{t.settings.oauthVaultLabel}</span>
              <span className="text-muted-foreground">
                {status?.vaultConfigured ? t.settings.oauthConfigured : t.settings.oauthMissing}
              </span>
              {status?.vaultKeyId ? (
                <span className="text-xs text-muted-foreground">
                  {t.settings.oauthVaultKeyId}: {status.vaultKeyId}
                </span>
              ) : null}
            </div>
            <label className="mt-3 grid gap-1 text-sm" htmlFor="oauth-vault-key">
              <span className="text-xs text-muted-foreground">{t.settings.oauthVaultKeyInput}</span>
              <input
                id="oauth-vault-key"
                type="password"
                autoComplete="off"
                className="rounded border border-border bg-background px-3 py-1.5 text-sm"
                value={tokenEncryptionKey}
                onChange={(event) => setTokenEncryptionKey(event.target.value)}
                placeholder={t.settings.oauthSecretPlaceholder}
              />
            </label>
            <div className="mt-3">
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void handleSave(true)}
              >
                {status?.vaultConfigured ? t.settings.oauthRotateVault : t.settings.oauthGenerateVault}
              </Button>
            </div>
          </div>

          {PROVIDERS.map((provider) => {
            const fields = providerFields[provider]
            const providerStatus = status?.[provider]
            return (
              <div key={provider} className="rounded border border-border/70 p-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium">{t.settings.oauthProviders[provider]}</span>
                  <span className="text-muted-foreground">
                    {providerStatus?.configured ? t.settings.oauthConfigured : t.settings.oauthMissing}
                  </span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{t.settings.oauthProviderHints[provider]}</p>
                <label className="mt-3 grid gap-1 text-sm" htmlFor={`oauth-${provider}-client-id`}>
                  <span className="text-xs text-muted-foreground">{t.settings.oauthClientId}</span>
                  <input
                    id={`oauth-${provider}-client-id`}
                    className="rounded border border-border bg-background px-3 py-1.5 text-sm"
                    value={fields.clientId}
                    onChange={(event) => fields.setClientId(event.target.value)}
                    autoComplete="off"
                  />
                </label>
                <label className="mt-2 grid gap-1 text-sm" htmlFor={`oauth-${provider}-client-secret`}>
                  <span className="text-xs text-muted-foreground">
                    {t.settings.oauthClientSecret}
                    {providerStatus?.secretConfigured ? ` · ${t.settings.oauthSecretKept}` : ''}
                  </span>
                  <input
                    id={`oauth-${provider}-client-secret`}
                    type="password"
                    autoComplete="new-password"
                    className="rounded border border-border bg-background px-3 py-1.5 text-sm"
                    value={fields.secret}
                    onChange={(event) => fields.setSecret(event.target.value)}
                    placeholder={t.settings.oauthSecretPlaceholder}
                  />
                </label>
              </div>
            )
          })}

          <div className="rounded border border-border/70 p-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">{t.settings.oauthYoutubeKeyLabel}</span>
              <span className="text-muted-foreground">
                {status?.youtubeApiKeyConfigured ? t.settings.oauthConfigured : t.settings.oauthMissing}
              </span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{t.settings.oauthYoutubeKeyHint}</p>
            <label className="mt-3 grid gap-1 text-sm" htmlFor="oauth-youtube-api-key">
              <span className="sr-only">{t.settings.oauthYoutubeKeyLabel}</span>
              <input
                id="oauth-youtube-api-key"
                type="password"
                autoComplete="off"
                className="w-full rounded border border-border bg-background px-3 py-1.5 text-sm"
                value={youtubeApiKey}
                onChange={(event) => setYoutubeApiKey(event.target.value)}
                placeholder={t.settings.oauthSecretPlaceholder}
              />
            </label>
          </div>

          <label className="grid gap-1 text-sm" htmlFor="oauth-redirect-uri">
            <span className="text-xs text-muted-foreground">{t.settings.oauthRedirectLabel}</span>
            <div className="flex flex-wrap gap-2">
              <input
                id="oauth-redirect-uri"
                className="min-w-[240px] flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
                value={oauthRedirectUri}
                onChange={(event) => setOauthRedirectUri(event.target.value)}
              />
              <Button variant="outline" disabled={!oauthRedirectUri} onClick={() => void copyRedirectUri()}>
                {t.settings.oauthCopyRedirect}
              </Button>
            </div>
            <span className="text-xs text-muted-foreground">{t.settings.oauthRedirectHint}</span>
          </label>

          <label className="grid gap-1 text-sm" htmlFor="oauth-success-redirect">
            <span className="text-xs text-muted-foreground">{t.settings.oauthSuccessRedirectLabel}</span>
            <input
              id="oauth-success-redirect"
              className="rounded border border-border bg-background px-3 py-1.5 text-sm"
              value={oauthSuccessRedirect}
              onChange={(event) => setOauthSuccessRedirect(event.target.value)}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={busy} onClick={() => void handleSave(false)}>
              {t.settings.oauthSave}
            </Button>
            <Link className="text-sm text-brand underline-offset-2 hover:underline" to="/creators">
              {t.settings.oauthOpenCreators}
            </Link>
          </div>
        </div>
      )}
      {message ? <p className="mt-4 text-sm text-success">{message}</p> : null}
      {error ? <p className="mt-4 text-sm text-danger">{error}</p> : null}
    </div>
  )
}
