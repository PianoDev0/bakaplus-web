<script lang="ts">
    import { onMount, untrack, type Component } from 'svelte';
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import { scheduleAfterAnimation } from '$lib/animationEngine';
    import { warmWhenIdle } from '$lib/navigation/idleWarmer';
    import TimetableHourModal from './TimetableHourModal.svelte';
    import ContextMenuModal from './ContextMenuModal.svelte';

    type ModalKey =
        | 'komens'
        | 'mark'
        | 'update'
        | 'account'
        | 'school'
        | 'transit'
        | 'tutorial'
        | 'qeroProfile'
        | 'qeroContact'
        | 'qeroChannel'
        | 'qeroMenu'
        | 'qeroPreview'
        | 'qeroCrop';

    const modalLoaders: Record<ModalKey, () => Promise<{ default: Component<any> }>> = {
        komens: () => import('./KomensModals.svelte'),
        mark: () => import('./MarkModals.svelte'),
        update: () => import('./UpdateModal.svelte'),
        account: () => import('./AccountSwitcherModal.svelte'),
        school: () => import('./SchoolLinkModal.svelte'),
        transit: () => import('$lib/components/TransitCard.svelte'),
        tutorial: () => import('$lib/components/TutorialModal.svelte'),
        qeroProfile: () => import('$lib/components/chat/QeroProfileModal.svelte'),
        qeroContact: () => import('$lib/components/chat/QeroContactModal.svelte'),
        qeroChannel: () => import('$lib/components/chat/QeroChannelModal.svelte'),
        qeroMenu: () => import('$lib/components/chat/QeroMessageMenuModal.svelte'),
        qeroPreview: () => import('$lib/components/chat/QeroImagePreviewModal.svelte'),
        qeroCrop: () => import('$lib/components/chat/QeroImageCropperModal.svelte')
    };

    let loaded = $state.raw<Partial<Record<ModalKey, Component<any>>>>({});
    const inflight = new Map<ModalKey, Promise<void>>();

    function ensureModal(key: ModalKey) {
        if (untrack(() => loaded[key]) || inflight.has(key)) return;
        const p = modalLoaders[key]()
            .then((mod) => {
                if (mod?.default) loaded = { ...loaded, [key]: mod.default };
            })
            .catch(() => {})
            .finally(() => {
                inflight.delete(key);
            });
        inflight.set(key, p);
    }

    const HOT_MODALS: ModalKey[] = ['account', 'mark', 'komens', 'transit'];
    const SECONDARY_WARM_MODALS: ModalKey[] = ['school', 'tutorial', 'update'];
    const CHAT_WARM_MODALS: ModalKey[] = ['qeroMenu', 'qeroProfile', 'qeroContact', 'qeroChannel', 'qeroPreview', 'qeroCrop'];

    onMount(() => {
        scheduleAfterAnimation(() => {
            HOT_MODALS.forEach(ensureModal);
        }, 250);
        return warmWhenIdle(
            SECONDARY_WARM_MODALS.map((k) => () => ensureModal(k)),
            { initialDelayMs: 900, stepGapMs: 140, inputQuietMs: 350 }
        );
    });

    $effect(() => {
        if (!app.isChatAccessible) return;
        return warmWhenIdle(
            CHAT_WARM_MODALS.map((k) => () => ensureModal(k)),
            { initialDelayMs: 900, stepGapMs: 140, inputQuietMs: 450 }
        );
    });

    $effect(() => {
        if (app.selectedMessage || app.showNewMessageModal) ensureModal('komens');
        if (app.selectedMark || app.showCertificates || app.selectedCertificate) ensureModal('mark');
        if (app.showUpdateModal) ensureModal('update');
        if (app.showAccountSwitcher) ensureModal('account');
        if (app.showLinkBakalariModal) ensureModal('school');
        if (app.showTransitModal && app.transitConfig.enabled && app.transitConfig.fromStop && app.transitConfig.toStop) ensureModal('transit');
        if (app.showTutorialModal) ensureModal('tutorial');
        if (app.isChatAccessible) {
            if (qero.showProfileModal && qero.user) ensureModal('qeroProfile');
            if (qero.profileContactId) ensureModal('qeroContact');
            if (qero.channelModal) ensureModal('qeroChannel');
            if (qero.messageMenu) ensureModal('qeroMenu');
            if (qero.imagePreview) ensureModal('qeroPreview');
            if (qero.pendingCrop) ensureModal('qeroCrop');
        }
    });
</script>

<TimetableHourModal />
<ContextMenuModal />

{#if loaded.komens}
    {@const KomensModals = loaded.komens}
    <KomensModals />
{/if}
{#if loaded.mark}
    {@const MarkModals = loaded.mark}
    <MarkModals />
{/if}
{#if loaded.update}
    {@const UpdateModal = loaded.update}
    <UpdateModal />
{/if}
{#if loaded.account}
    {@const AccountSwitcherModal = loaded.account}
    <AccountSwitcherModal />
{/if}
{#if loaded.school}
    {@const SchoolLinkModal = loaded.school}
    <SchoolLinkModal />
{/if}
{#if loaded.transit}
    {@const TransitCard = loaded.transit}
    <TransitCard {swipeToDismiss} />
{/if}
{#if loaded.tutorial}
    {@const TutorialModal = loaded.tutorial}
    <TutorialModal {swipeToDismiss} />
{/if}

{#if app.isChatAccessible}
    {#if loaded.qeroProfile}
        {@const QeroProfileModal = loaded.qeroProfile}
        <QeroProfileModal />
    {/if}
    {#if loaded.qeroContact}
        {@const QeroContactModal = loaded.qeroContact}
        <QeroContactModal />
    {/if}
    {#if loaded.qeroChannel}
        {@const QeroChannelModal = loaded.qeroChannel}
        <QeroChannelModal />
    {/if}
    {#if loaded.qeroMenu}
        {@const QeroMessageMenuModal = loaded.qeroMenu}
        <QeroMessageMenuModal />
    {/if}
    {#if loaded.qeroPreview}
        {@const QeroImagePreviewModal = loaded.qeroPreview}
        <QeroImagePreviewModal />
    {/if}
    {#if loaded.qeroCrop}
        {@const QeroImageCropperModal = loaded.qeroCrop}
        <QeroImageCropperModal
            file={qero.pendingCrop?.file ?? null}
            fileType={qero.pendingCrop?.fileType ?? 'PROFILE_PICTURE'}
            onCancel={() => qero.closeCropper()}
            onConfirm={async (croppedFile: File) => {
                const cb = qero.pendingCrop?.onConfirm;
                qero.closeCropper();
                if (cb) await cb(croppedFile);
            }}
        />
    {/if}
{/if}
