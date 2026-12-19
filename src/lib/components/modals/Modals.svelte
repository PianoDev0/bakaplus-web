<script lang="ts">
    import { app } from '$lib/store.svelte';
    import { qero } from '$lib/qero/qero.svelte';
    import { swipeToDismiss } from '$lib/swipeToDismiss';
    import TimetableHourModal from './TimetableHourModal.svelte';
    import ContextMenuModal from './ContextMenuModal.svelte';
    import KomensModals from './KomensModals.svelte';
    import MarkModals from './MarkModals.svelte';
    import UpdateModal from './UpdateModal.svelte';
    import AccountSwitcherModal from './AccountSwitcherModal.svelte';
    import SchoolLinkModal from './SchoolLinkModal.svelte';
    import TransitCard from '$lib/components/TransitCard.svelte';
    import TutorialModal from '$lib/components/TutorialModal.svelte';
    import QeroProfileModal from '$lib/components/chat/QeroProfileModal.svelte';
    import QeroContactModal from '$lib/components/chat/QeroContactModal.svelte';
    import QeroChannelModal from '$lib/components/chat/QeroChannelModal.svelte';
    import QeroMessageMenuModal from '$lib/components/chat/QeroMessageMenuModal.svelte';
    import QeroImagePreviewModal from '$lib/components/chat/QeroImagePreviewModal.svelte';
    import QeroImageCropperModal from '$lib/components/chat/QeroImageCropperModal.svelte';
</script>

<TimetableHourModal />
<ContextMenuModal />
<KomensModals />
<MarkModals />
<UpdateModal />
<AccountSwitcherModal />
<SchoolLinkModal />
<TransitCard {swipeToDismiss} />
<TutorialModal {swipeToDismiss} />

{#if app.isChatAccessible}
    <QeroProfileModal />
    <QeroContactModal />
    <QeroChannelModal />
    <QeroMessageMenuModal />
    <QeroImagePreviewModal />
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
