export type SettingsSectionId = 'appearance' | 'widgets' | 'calculations' | 'privacy' | 'notifications' | 'transit' | 'backup';

export type TipAction =
    | {
          type: 'tab';
          tab: 'dashboard' | 'marks' | 'homeworks' | 'menu';
          view?: 'main' | 'komens' | 'history' | 'absence' | 'measures' | 'omluvenky' | 'strava' | 'settings';
          komensTab?: 'received' | 'sent' | 'noticeboard';
          marksTab?: 'subjects' | 'recent' | 'certificates';
          homeworksTab?: 'all' | 'pending' | 'done' | 'history';
      }
    | { type: 'settings'; section: SettingsSectionId }
    | { type: 'transit' }
    | { type: 'tutorial'; modalTab?: 'guide' | 'tips' };

export interface TutorialStep {
    id: string;
    badge: string;
    title: string;
    description: string;
    highlight: string;
    icon: 'compass' | 'calendar' | 'award' | 'bus' | 'sparkles' | 'bell';
    action?: TipAction;
    actionLabel?: string;
}

export interface DidYouKnowTip {
    id: string;
    tag: string;
    title: string;
    body: string;
    action?: TipAction;
    actionLabel?: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
    {
        id: 'overview',
        badge: 'Krok 1',
        title: 'Rychlý přehled na jednom místě',
        description:
            'Karta Přehled spojuje aktuální i nadcházející hodinu, rozvrh, nejnovější známky, úkoly i ranní spoje MHD. Klepnutím na kteroukoli dlaždici skočíš rovnou do detailu.',
        highlight: 'Dlaždici Průměr můžeš jedním klepnutím rozkliknout rovnou na Známky.',
        icon: 'compass',
        action: { type: 'tab', tab: 'dashboard' },
        actionLabel: 'Přejít na Přehled'
    },
    {
        id: 'timetable',
        badge: 'Krok 2',
        title: 'Rozvrh, suplování a stálý rozvrh',
        description:
            'Přímo na Přehledu vidíš rozvrh se změnami i odpadlými hodinami. Nad rozvrhem přepneš na stálý rozvrh bez suplování nebo stáhneš rozvrh na další dny.',
        highlight: 'Klepnutím na konkrétní hodinu zobrazíš učebnu, učitele, téma i případnou poznámku.',
        icon: 'calendar',
        action: { type: 'tab', tab: 'dashboard' },
        actionLabel: 'Zobrazit Rozvrh'
    },
    {
        id: 'marks',
        badge: 'Krok 3',
        title: 'Známky, váhy a předměty',
        description:
            'V sekci Známky najdeš přehled předmětů s vypočítaným váženým průměrem, seznam nejnovějších známek i vysvědčení. Průměry se aktualizují automaticky po synchronizaci.',
        highlight: 'Klepnutím na známku uvidíš její přesnou váhu, datum zapsání i slovní komentář.',
        icon: 'award',
        action: { type: 'tab', tab: 'marks', marksTab: 'subjects' },
        actionLabel: 'Otevřít Známky'
    },
    {
        id: 'transit',
        badge: 'Krok 4',
        title: 'Spoje MHD podle tvého rozvrhu',
        description:
            'Nastav si domácí a školní zastávku v Nastavení a Student+ ti na Přehledu ukáže nejbližší odjezd domů i ranní spoj podle toho, na kolik hodin ti začíná škola.',
        highlight: 'Klepnutím na dlaždici dopravy otevřeš přehled dalších spojů a odjezdů.',
        icon: 'bus',
        action: { type: 'settings', section: 'transit' },
        actionLabel: 'Nastavit spoje MHD'
    },
    {
        id: 'messages',
        badge: 'Krok 5',
        title: 'Zprávy, Nástěnka a Úkoly',
        description:
            'V Menu najdeš Komens rozdělený na Přijaté, Odeslané a Nástěnku, přehled Absencí, Omluvenky i Stravu. Úkoly mají navíc vlastní záložku ve spodní liště.',
        highlight: 'Na mobilu můžeš otevřená okna zavřít gestem tažením prstu dolů.',
        icon: 'bell',
        action: { type: 'tab', tab: 'menu', view: 'komens', komensTab: 'noticeboard' },
        actionLabel: 'Mrknout na Nástěnku'
    },
    {
        id: 'tips',
        badge: 'Krok 6',
        title: 'Vlastní vzhled, gesta a další tipy',
        description:
            'V Nastavení si přepneš světlý nebo tmavý vzhled, správu dat i dopravu. Pod Nastavením v Menu navíc najdeš náhodný tip „Víš, že…?“ s odkazem na všechny tipy.',
        highlight: 'V kartě „Víš, že…?“ pod Nastavením můžeš přes „Všechny tipy →“ otevřít kompletní seznam i tohoto průvodce.',
        icon: 'sparkles',
        action: { type: 'settings', section: 'appearance' },
        actionLabel: 'Otevřít Nastavení'
    }
];

export const DID_YOU_KNOW_TIPS: DidYouKnowTip[] = [
    {
        id: 'morning-transit',
        tag: 'Doprava',
        title: 'Ranní autobus přesně podle první hodiny',
        body: 'Na kartě Přehled se umí zobrazit i doporučený ranní spoj podle toho, na kolik hodin ti podle rozvrhu začíná vyučování.',
        action: { type: 'settings', section: 'transit' },
        actionLabel: 'Nastavit spoje'
    },
    {
        id: 'permanent-timetable',
        tag: 'Rozvrh',
        title: 'Rychlé přepnutí na stálý rozvrh',
        body: 'Na Přehledu můžeš kdykoli přepnout mezi aktuálním týdnem se suplováním a stálým rozvrhem bez změn nebo si stáhnout další týden.',
        action: { type: 'tab', tab: 'dashboard' },
        actionLabel: 'Přejít na Přehled'
    },
    {
        id: 'swipe-dismiss',
        tag: 'Ovládání',
        title: 'Okna zavřeš tažením dolů',
        body: 'Když otevřeš detail hodiny, známky, zprávy nebo jízdního řádu, stačí okno stáhnout prstem dolů místo hledání křížku.'
    },
    {
        id: 'noticeboard',
        tag: 'Komunikace',
        title: 'Nástěnka má vlastní záložku v Komens',
        body: 'Školní oznámení z nástěnky najdeš v Menu → Zprávy hned vedle přijatých a odeslaných zpráv včetně celého textu.',
        action: { type: 'tab', tab: 'menu', view: 'komens', komensTab: 'noticeboard' },
        actionLabel: 'Otevřít Nástěnku'
    },
    {
        id: 'theme-mode',
        tag: 'Vzhled',
        title: 'Světlý i tmavý režim v Nastavení',
        body: 'V Menu → Nastavení si můžeš kdykoli přepnout vzhled aplikace i další předvolby zobrazení.',
        action: { type: 'settings', section: 'appearance' },
        actionLabel: 'Upravit vzhled'
    },
    {
        id: 'mark-details',
        tag: 'Známky',
        title: 'Každá známka ukrývá váhu i poznámku',
        body: 'Klepni na libovolnou známku v sekci Známky a uvidíš její přesnou váhu do průměru, téma zkoušení i datum zápisu.',
        action: { type: 'tab', tab: 'marks', marksTab: 'recent' },
        actionLabel: 'Přejít na Známky'
    },
    {
        id: 'absence-overview',
        tag: 'Absence',
        title: 'Zameškané hodiny podle předmětů',
        body: 'Sekce Absence v Menu ti kromě historie jednotlivých dnů ukáže i souhrn absence rozpočítaný po předmětech.',
        action: { type: 'tab', tab: 'menu', view: 'absence' },
        actionLabel: 'Otevřít Absenci'
    },
    {
        id: 'homeworks-badge',
        tag: 'Úkoly',
        title: 'Aktivní domácí úkoly vždy po ruce',
        body: 'Termíny odevzdání i zadání úkolů najdeš v záložce Úkoly nebo jako souhrn přímo na úvodním Přehledu.',
        action: { type: 'tab', tab: 'homeworks', homeworksTab: 'pending' },
        actionLabel: 'Zobrazit Úkoly'
    },
    {
        id: 'guide-anytime',
        tag: 'Nápověda',
        title: 'Všechny tipy i průvodce na jedno klepnutí',
        body: 'Přes odkaz „Všechny tipy →“ na kartě „Víš, že…?“ pod Nastavením otevřeš kompletní přehled tipů i krokového průvodce.'
    }
];
