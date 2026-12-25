/**
 * Speaker toggle in the composer dock row.
 *
 * The switch is persisted as this plugin's volatile `enabled` field through
 * the shipped Settings Remote. The Host reads that live value before every
 * chime, so muting also stops the one-minute reminders immediately.
 *
 * Every binding lives inside the factory: the module loader may evaluate this
 * script more than once in one global scope, so a top-level `const` would throw
 * "Identifier has already been declared" on the second run.
 */

window.__ModuleLoader__.load({
  id: 'dsh-approval-chime',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'approvalChime'
    const SETTINGS_NS = 'approval-chime'

    const en = {
      label: 'Approval sound',
      enable: 'Turn on approval sound',
      disable: 'Mute approval sound',
      loading: 'Checking approval sound setting…',
      saving: 'Saving approval sound setting…',
      saveFailed: 'Could not save the approval sound setting',
      unavailable: 'The approval sound setting is unavailable',
    }
    const pt = {
      label: 'Som de aprovação',
      enable: 'Ativar aviso sonoro de aprovação',
      disable: 'Silenciar aviso sonoro de aprovação',
      loading: 'Verificando a configuração do aviso sonoro…',
      saving: 'Salvando a configuração do aviso sonoro…',
      saveFailed: 'Não foi possível salvar a configuração do aviso sonoro',
      unavailable: 'A configuração do aviso sonoro não está disponível',
    }

    function errorMessage(error) {
      return error instanceof Error ? error.message : String(error)
    }

    function speakerIcon(enabled) {
      const common = {
        viewBox: '0 0 16 16',
        width: 15,
        height: 15,
        'aria-hidden': true,
        focusable: 'false',
        style: { display: 'block' },
      }
      const speaker = h('path', {
        d: 'M1.9 6.1h2.5l3.2-2.6v9L4.4 9.9H1.9z',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinejoin: 'round',
      })
      if (!enabled) {
        return h('svg', common,
          speaker,
          h('path', {
            d: 'M10 6.1l3.8 3.8M13.8 6.1L10 9.9',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.4,
            strokeLinecap: 'round',
          }))
      }
      return h('svg', common,
        speaker,
        h('path', {
          d: 'M9.5 6.1a2.7 2.7 0 0 1 0 3.8',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.35,
          strokeLinecap: 'round',
        }),
        h('path', {
          d: 'M11.4 4.3a5.2 5.2 0 0 1 0 7.4',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.35,
          strokeLinecap: 'round',
        }))
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.settings'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, 'en', en), 'approval-chime: en dictionary')
        ctx.effect(() => ctx.locale.register(NS, 'pt', pt), 'approval-chime: pt dictionary')
        const t = ctx.locale.bind(NS)

        // `phase` is loading, ready, saving, or error. Notifications use the
        // Host's live Setting, so a failed save never changes what sounds.
        let state = { phase: 'loading', enabled: true, error: null }
        const listeners = new Set()
        const publish = (next) => {
          state = next
          for (const listener of [...listeners]) listener()
        }

        const describeSetting = async () => {
          let response
          try {
            response = await ctx.remote.settings.describe()
          } catch (error) {
            publish({ phase: 'error', enabled: state.enabled, error: errorMessage(error) })
            return
          }
          if (!response.ok) {
            publish({ phase: 'error', enabled: state.enabled, error: response.error.message })
            return
          }
          const view = response.value.namespaces.find((entry) => entry.ns === SETTINGS_NS)
          if (view === undefined) {
            publish({ phase: 'error', enabled: state.enabled, error: t('unavailable') })
            return
          }
          const value = view.value
          const enabled = value !== null && typeof value === 'object' && 'enabled' in value
            ? value.enabled !== false
            : true
          publish({ phase: 'ready', enabled, error: null })
        }

        const toggle = async () => {
          if (state.phase !== 'ready') return
          const before = state
          const next = !before.enabled
          publish({ ...before, phase: 'saving', enabled: next, error: null })

          let response
          try {
            response = await ctx.remote.settings.update(SETTINGS_NS, { enabled: next }, undefined)
          } catch (error) {
            publish({ ...before, phase: 'ready', error: errorMessage(error) })
            return
          }
          if (!response.ok) {
            const message = response.error.message
            console.warn(`approval-chime: ${message}`)
            publish({ ...before, phase: 'ready', error: message })
            return
          }
          const returned = response.value.value
          const saved = returned !== null && typeof returned === 'object' && typeof returned.enabled === 'boolean'
            ? returned.enabled
            : next
          publish({ phase: 'ready', enabled: saved, error: null })
        }

        const subscribe = (listener) => {
          listeners.add(listener)
          if (listeners.size === 1 && state.phase !== 'saving') void describeSetting()
          return () => { listeners.delete(listener) }
        }

        // The dock row is the horizontal footer under the composer card. The
        // same flex ordering as the neighbouring balance chip puts this after
        // the built-in context meter and account balance, at the far right.
        const anchorStyle = {
          display: 'inline-flex',
          minWidth: 0,
          alignItems: 'center',
          order: 20,
          lineHeight: 'calc(20px + var(--dsh-content-font-delta-secondary, 0px))',
        }
        const CSS = [
          '.dsh-approval-chime-toggle{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;width:24px;height:22px;padding:0;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;line-height:inherit;cursor:pointer}',
          '.dsh-approval-chime-toggle>svg{width:15px;height:15px;flex:none}',
          '.dsh-approval-chime-toggle[data-approval-chime="on"]{color:var(--dsw-alias-label-secondary)}',
          '@media (hover:hover){.dsh-approval-chime-toggle:not(:disabled):hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}}',
          '.dsh-approval-chime-toggle:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
          '.dsh-approval-chime-toggle:disabled{cursor:default}',
          '.dsh-approval-chime-toggle[data-approval-chime="off"]{opacity:.72}',
          '.dsh-approval-chime-toggle[data-approval-chime="loading"]{opacity:.45}',
          '.dsh-approval-chime-toggle[data-approval-chime="saving"]{opacity:.65}',
          '.dsh-approval-chime-toggle[data-approval-chime="error"]{opacity:.6}',
        ].join('')
        ctx.effect(() => {
          const style = document.createElement('style')
          style.dataset.dshApprovalChime = ''
          style.textContent = CSS
          document.head.append(style)
          return () => { style.remove() }
        }, 'approval-chime: sound toggle styles')

        function SoundToggle() {
          const [current, setCurrent] = React.useState(state)
          React.useEffect(() => subscribe(() => setCurrent(state)), [])

          const ready = current.phase === 'ready'
          let title = current.enabled ? t('disable') : t('enable')
          if (current.phase === 'loading') title = t('loading')
          else if (current.phase === 'saving') title = t('saving')
          else if (current.phase === 'error') title = `${t('unavailable')}: ${current.error ?? ''}`
          else if (current.error !== null) title = `${t('saveFailed')}: ${current.error}`

          return h('span', {
            'data-approval-chime-dock': '',
            style: anchorStyle,
          }, h('button', {
            type: 'button',
            className: 'dsh-approval-chime-toggle',
            'aria-label': t('label'),
            'aria-pressed': current.enabled,
            'aria-busy': current.phase === 'loading' || current.phase === 'saving',
            'data-approval-chime': ready ? (current.enabled ? 'on' : 'off') : current.phase,
            title,
            disabled: !ready,
            onClick: () => { void toggle() },
          }, speakerIcon(current.enabled)))
        }

        ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
          name: 'conversation.composer.dock',
          id: 'approval-chime-sound',
          order: 3,
          locale: NS,
        }, SoundToggle))
      },
    }
  },
})
