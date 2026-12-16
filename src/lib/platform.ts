export function isNativeStudentPlusApp(): boolean {
    if (typeof window === 'undefined') return false;
    const ua = navigator.userAgent || '';
    return (
        Boolean((window as any).AndroidApp) ||
        /(?:BakaPlus|StudentPlus)\/[0-9]+(?:\.[0-9]+)*/i.test(ua)
    );
}

export function detectAndroidBrowserSync(): boolean {
    if (typeof window === 'undefined') return false;
    if (isNativeStudentPlusApp()) return false;

    const ua = navigator.userAgent || '';
    const platform = (navigator.platform || '').toLowerCase();
    const uaDataPlatform = String((navigator as any).userAgentData?.platform || '').toLowerCase();

    if (/Android/i.test(ua) || uaDataPlatform === 'android' || /android/i.test(platform)) {
        return true;
    }

    const looksLinuxDesktop = /Linux/i.test(ua) || platform.includes('linux');
    const hasTouch = (navigator.maxTouchPoints || 0) > 0;
    const coarsePrimary = window.matchMedia('(pointer: coarse)').matches;
    const noHoverOrFine =
        window.matchMedia('(hover: none)').matches ||
        !window.matchMedia('(any-pointer: fine)').matches;

    return looksLinuxDesktop && hasTouch && coarsePrimary && noHoverOrFine;
}

export async function detectAndroidBrowserAsync(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if (isNativeStudentPlusApp()) return false;
    if (detectAndroidBrowserSync()) return true;

    const uaData = (navigator as any).userAgentData;
    if (uaData?.getHighEntropyValues) {
        try {
            const hints = await uaData.getHighEntropyValues(['platform']);
            if (isNativeStudentPlusApp()) return false;
            return String(hints?.platform || '').toLowerCase() === 'android';
        } catch {
            return false;
        }
    }
    return false;
}
