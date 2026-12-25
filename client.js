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
      label: 'Approval chime',
      short: 'Sound',
      retry: 'Try again',
      notSaved: 'Not saved',
      enable: 'Turn on approval sound',
      disable: 'Mute approval sound',
      loading: 'Checking approval sound setting…',
      saving: 'Saving approval sound setting…',
      saveFailed: 'Could not save the approval sound setting',
      unavailable: 'The approval sound setting is unavailable',
    }
    const pt = {
      label: 'Aviso sonoro de aprovação',
      short: 'Som',
      retry: 'Tentar novamente',
      notSaved: 'Não salvo',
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

        // `phase` is loading, ready, saving, or error. `enabled` stays null
        // until a read succeeds, so the loading icon never claims to be on.
        let state = { phase: 'loading', enabled: null, error: null }
        const listeners = new Set()
        let describing = false
        const publish = (next) => {
          state = next
          for (const listener of [...listeners]) listener()
        }

        const describeSetting = async () => {
          if (describing) return
          describing = true
          publish({ phase: 'loading', enabled: null, error: null })
          try {
            let response
            try {
              response = await ctx.remote.settings.describe()
            } catch (error) {
              publish({ phase: 'error', enabled: null, error: errorMessage(error) })
              return
            }
            if (!response.ok) {
              publish({ phase: 'error', enabled: null, error: response.error.message })
              return
            }
            const view = response.value.namespaces.find((entry) => entry.ns === SETTINGS_NS)
            if (view === undefined) {
              publish({ phase: 'error', enabled: null, error: t('unavailable') })
              return
            }
            const value = view.value
            const enabled = value !== null && typeof value === 'object' && 'enabled' in value
              ? value.enabled !== false
              : true
            publish({ phase: 'ready', enabled, error: null })
          } catch (error) {
            publish({ phase: 'error', enabled: null, error: errorMessage(error) })
          } finally {
            describing = false
          }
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
          if (listeners.size === 1 && state.phase !== 'saving' && !describing) void describeSetting()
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
          fontSize: 'calc(var(--dsh-content-font-size-secondary, 13px) - 1px)',
          lineHeight: 'calc(20px + var(--dsh-content-font-delta-secondary, 0px))',
        }
        const CSS = [
          '.dsh-approval-chime-toggle{display:inline-flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;min-height:24px;padding:1px 8px;border:none;border-radius:var(--dsw-radius-sm);background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-variant-numeric:tabular-nums;line-height:inherit;white-space:nowrap;cursor:pointer;flex:none}',
          '.dsh-approval-chime-toggle>svg{width:15px;height:15px;flex:none}',
          '.dsh-approval-chime-toggle>.dsh-approval-chime-label{min-width:0}',
          '.dsh-approval-chime-toggle[data-approval-chime="on"]{color:var(--dsw-alias-label-secondary)}',
          '@media (hover:hover){.dsh-approval-chime-toggle:not(:disabled):not([aria-disabled="true"]):hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}}',
          '.dsh-approval-chime-toggle:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
          '.dsh-approval-chime-toggle:disabled{cursor:default}',
          '.dsh-approval-chime-toggle[aria-disabled="true"]{cursor:default}',
          '.dsh-approval-chime-toggle[data-approval-chime="off"]{opacity:.72}',
          '.dsh-approval-chime-toggle[data-approval-chime="loading"]{opacity:.45}',
          '.dsh-approval-chime-toggle[data-approval-chime="saving"]{opacity:.65}',
          '.dsh-approval-chime-toggle[data-approval-chime="error"]{color:var(--dsw-alias-label-secondary);opacity:.85}',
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

          const hasError = current.phase === 'error'
            || (current.phase === 'ready' && current.error !== null)
          const stateName = current.phase === 'ready'
            ? (hasError ? 'error' : (current.enabled ? 'on' : 'off'))
            : current.phase
          const label = current.phase === 'error'
            ? t('retry')
            : (current.phase === 'ready' && current.error !== null ? t('notSaved') : t('short'))
          let ariaLabel = t('label')
          if (current.phase === 'error') {
            ariaLabel = `${t('label')} — ${t('unavailable')}. ${t('retry')}`
          } else if (hasError) {
            ariaLabel = `${t('label')} — ${t('notSaved')}. ${t('retry')}`
          }
          let title
          if (current.phase === 'loading') title = t('loading')
          else if (current.phase === 'saving') title = t('saving')
          else if (hasError) title = `${current.phase === 'error' ? t('unavailable') : t('saveFailed')}: ${current.error ?? ''}`
          else title = current.enabled ? t('disable') : t('enable')

          return h('span', {
            'data-approval-chime-dock': '',
            style: anchorStyle,
          }, h('button', {
            type: 'button',
            className: 'dsh-approval-chime-toggle',
            'aria-label': ariaLabel,
            'aria-pressed': current.enabled === null ? undefined : current.enabled,
            'aria-busy': current.phase === 'loading' || current.phase === 'saving',
            'aria-disabled': current.phase === 'loading' || current.phase === 'saving' ? true : undefined,
            'data-approval-chime': stateName,
            title,
            onClick: () => {
              if (current.phase === 'error') void describeSetting()
              else if (current.phase === 'ready') void toggle()
            },
          }, speakerIcon(current.enabled === true),
          h('span', { className: 'dsh-approval-chime-label' }, label)))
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
