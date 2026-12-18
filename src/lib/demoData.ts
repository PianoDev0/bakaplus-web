export interface DemoTransitStop {
    id: string;
    name: string;
}

function pad2(n: number): string {
    return String(n).padStart(2, '0');
}

function addDays(base: Date, days: number): Date {
    const d = new Date(base);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + days);
    return d;
}

function getMondayOfWeek(now: Date): Date {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    const day = d.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    d.setDate(d.getDate() + diff);
    return d;
}

function toIsoDate(d: Date): string {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function toCzechDotDate(d: Date): string {
    return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function seededInt(seed: number, mod: number): number {
    let x = (seed ^ 0x9e3779b9) >>> 0;
    x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
    x = (x ^ (x >>> 16)) >>> 0;
    return mod > 0 ? x % mod : 0;
}

const SUBJECT_THEMES: Record<string, string[]> = {
    MA: [
        'Kvadratické rovnice s parametrem',
        'Goniometrické funkce a jejich grafy',
        'Logaritmické rovnice — procvičování',
        'Analytická geometrie v rovině',
        'Kombinatorika a pravděpodobnost',
        'Posloupnosti a řady — úvod'
    ],
    FY: [
        'Elektromagnetická indukce — laboratorní měření',
        'Střídavý proud — výpočetní úlohy',
        'Optika — lom a odraz světla',
        'Termodynamika a tepelné stroje',
        'Kmitání a mechanické vlnění',
        'Atomová a jaderná fyzika'
    ],
    CJ: [
        'Karel Čapek — Bílá nemoc',
        'Stylistika — úvaha a fejeton',
        'Česká poezie 20. století',
        'Rozbor uměleckého textu',
        'Meziválečná světová próza',
        'Syntax a větné členy — opakování'
    ],
    AJ: [
        'Conditionals & Reading comprehension',
        'Speaking — Modern technologies',
        'Essay writing workshop',
        'Reported speech & Listening',
        'Phrasal verbs in context',
        'Culture & Media discussion'
    ],
    IVT: [
        'Relační databáze a SQL',
        'Počítačové sítě a protokol HTTP',
        'Seminář — webové API',
        'Základy kybernetické bezpečnosti',
        'Algoritmizace a datové struktury',
        'Verzování kódu v Gitu'
    ],
    DE: [
        'Meziválečné Československo',
        'Druhá světová válka — klíčové bitvy',
        'Studená válka a rozdělení Evropy',
        'Průmyslová revoluce v českých zemích',
        'Evropa po roce 1989'
    ],
    CH: [
        'Karboxylové kyseliny a deriváty',
        'Alkoholy, fenoly a ethery',
        'Chemická kinetika a rovnováha',
        'Biochemie — sacharidy a lipidy',
        'Redoxní reakce a elektrochemie'
    ],
    BI: [
        'Genetika člověka a dědičnost',
        'Nervová a smyslová soustava',
        'Ekologie a ochrana přírody',
        'Imunitní systém člověka',
        'Buněčný cyklus a dělení buněk'
    ],
    ZE: [
        'Regionální geografie Evropy',
        'Světové hospodářství a globalizace',
        'Demografie a urbanizace',
        'Geografie Asie — vybrané státy'
    ],
    ZSV: [
        'Ústava ČR a dělba moci',
        'Základy makroekonomie a inflace',
        'Evropská unie a její instituce',
        'Lidská práva a právní stát'
    ],
    TV: [
        'Volejbal — herní kombinace',
        'Basketbal — obrana a střelba',
        'Kondiční kruhový trénink',
        'Badminton — turnaj dvojic'
    ],
    TH: [
        'Organizační záležitosti třídy',
        'Plánování školního výletu',
        'Hodnocení prospěchu a absence',
        'Příprava na maturitní semináře'
    ]
};

const SUBSTITUTE_TEACHERS = [
    'Mgr. Jakub Nový',
    'Mgr. Klára Dvořáková',
    'Ing. Marek Šťastný',
    'PhDr. Martin Černý',
    'Mgr. Petra Veselá'
];

function teacherAbbrev(fullName: string): string {
    const clean = String(fullName || '').replace(/^(Mgr\.|Ing\.|RNDr\.|PhDr\.|Bc\.|PaedDr\.)\s+/i, '').trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    const surname = parts.length > 0 ? parts[parts.length - 1] : clean;
    return surname.slice(0, 2);
}

const ALT_ROOMS = ['U108', 'U215', 'U304', 'Lab 1', 'PC2', 'J04', 'Aula'];

const DEMO_NOTICES = [
    'Písemná práce z aktuální kapitoly.',
    'Přines si laboratorní protokol a plášť.',
    'Odevzdání domácího projektu do začátku hodiny.',
    'Přinést rýsovací potřeby a kalkulačku.',
    'Skupinová prezentace — příprava 10 min.'
];

function buildWeekTimetable(
    monday: Date,
    variant: 'current' | 'next' | 'prev' | 'permanent',
    weekIndex = 0,
    now = new Date()
) {
    const dayNames = ['Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek'];
    const todayIso = toIsoDate(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const toMinutes = (hhmm: string) => {
        const [h, m] = String(hhmm || '0:0').split(':').map(Number);
        return (h || 0) * 60 + (m || 0);
    };

    const baseSchedules: Array<Array<any>> = [
        [
            { hour: 1, caption: '1', beginTime: '08:00', endTime: '08:45', subject: 'MA', subjectName: 'Matematika', room: 'U204', teacher: 'Mgr. Pavel Dvořák', theme: 'Kvadratické rovnice s parametrem', recorded: true },
            {
                hour: 2,
                caption: '2',
                beginTime: '08:55',
                endTime: '09:40',
                subject: 'FY',
                subjectName: 'Fyzika',
                room: 'Lab 2',
                teacher: 'RNDr. Jana Králová',
                theme: 'Elektromagnetická indukce — laboratorní měření',
                notice: variant === 'current' ? 'Přines si laboratorní protokol.' : '',
                recorded: true,
                ...(variant === 'current'
                    ? {
                          change: {
                              ChangeType: 'RoomChange',
                              TypeName: 'Změna učebny',
                              Description: 'Přesun z U105 do Lab 2'
                          }
                      }
                    : {})
            },
            { hour: 3, caption: '3', beginTime: '10:00', endTime: '10:45', subject: 'CJ', subjectName: 'Český jazyk a literatura', room: 'U301', teacher: 'PhDr. Eva Malá', theme: 'Karel Čapek — Bílá nemoc', recorded: true },
            { hour: 4, caption: '4', beginTime: '10:55', endTime: '11:40', subject: 'AJ', subjectName: 'Anglický jazyk', room: 'J12', group: '1. sk', teacher: 'Mgr. Tomáš Veselý', theme: 'Conditionals & Reading comprehension', recorded: true },
            { hour: 5, caption: '5', beginTime: '11:50', endTime: '12:35', subject: 'IVT', subjectName: 'Informatika', room: 'PC1', group: '1. sk', teacher: 'Ing. Jakub Procházka', theme: 'Relační databáze a SQL', recorded: false },
            {
                hour: 6,
                caption: '6',
                beginTime: '12:45',
                endTime: '13:30',
                subject: 'TV',
                subjectName: 'Tělesná výchova',
                room: 'Hala',
                teacher: 'Mgr. Lukáš Beneš',
                theme: '',
                ...(variant === 'current'
                    ? {
                          change: {
                              ChangeType: 'Canceled',
                              TypeName: 'Odpadá',
                              Description: 'Odpadá — okresní turnaj'
                          }
                      }
                    : {})
            }
        ],
        [
            { hour: 1, caption: '1', beginTime: '08:00', endTime: '08:45', subject: 'DE', subjectName: 'Dějepis', room: 'U112', teacher: 'Mgr. Karel Horák', theme: 'Meziválečné Československo' },
            { hour: 2, caption: '2', beginTime: '08:55', endTime: '09:40', subject: 'MA', subjectName: 'Matematika', room: 'U204', teacher: 'Mgr. Pavel Dvořák', theme: 'Procvičování před písemnou prací' },
            { hour: 3, caption: '3', beginTime: '10:00', endTime: '10:45', subject: 'AJ', subjectName: 'Anglický jazyk', room: 'J12', group: '1. sk', teacher: 'Mgr. Tomáš Veselý', theme: 'Speaking — Modern technologies' },
            { hour: 4, caption: '4', beginTime: '10:55', endTime: '11:40', subject: 'CH', subjectName: 'Chemie', room: 'CH1', teacher: 'Mgr. Lucie Svobodová', theme: 'Karboxylové kyseliny a deriváty' },
            { hour: 5, caption: '5', beginTime: '11:50', endTime: '12:35', subject: 'ZE', subjectName: 'Zeměpis', room: 'U210', teacher: 'Mgr. Petr Kříž', theme: 'Regionální geografie Evropy' }
        ],
        [
            { hour: 1, caption: '1', beginTime: '08:00', endTime: '08:45', subject: 'CJ', subjectName: 'Český jazyk a literatura', room: 'U301', teacher: 'PhDr. Eva Malá', theme: 'Stylistika — úvaha a fejeton' },
            { hour: 2, caption: '2', beginTime: '08:55', endTime: '09:40', subject: 'BI', subjectName: 'Biologie', room: 'B2', teacher: 'Mgr. Hana Pokorná', theme: 'Genetika člověka a dědičnost' },
            { hour: 3, caption: '3', beginTime: '10:00', endTime: '10:45', subject: 'FY', subjectName: 'Fyzika', room: 'U105', teacher: 'RNDr. Jana Králová', theme: 'Střídavý proud — výpočetní úlohy' },
            {
                hour: 4,
                caption: '4',
                beginTime: '10:55',
                endTime: '11:40',
                subject: 'MA',
                subjectName: 'Matematika',
                room: 'U204',
                teacher: 'Mgr. Jakub Nový',
                theme: 'Goniometrie v pravoúhlém trojúhelníku',
                ...(variant === 'current'
                    ? {
                          change: {
                              ChangeType: 'Substitution',
                              TypeName: 'Suplování',
                              Description: 'Supluje Mgr. Jakub Nový'
                          }
                      }
                    : {})
            },
            { hour: 5, caption: '5', beginTime: '11:50', endTime: '12:35', subject: 'ZSV', subjectName: 'Základy společenských věd', room: 'U112', teacher: 'Mgr. Karel Horák', theme: 'Ústava ČR a dělba moci' },
            { hour: 6, caption: '6', beginTime: '12:45', endTime: '13:30', subject: '', subjectName: '', room: '', theme: '', isEmpty: true },
            { hour: 7, caption: '7', beginTime: '13:40', endTime: '14:25', subject: 'IVT', subjectName: 'Informatika', room: 'PC1', teacher: 'Ing. Jakub Procházka', theme: 'Seminář — webové API' }
        ],
        [
            { hour: 1, caption: '1', beginTime: '08:00', endTime: '08:45', subject: 'AJ', subjectName: 'Anglický jazyk', room: 'J12', group: '1. sk', teacher: 'Mgr. Tomáš Veselý', theme: 'Essay writing workshop' },
            { hour: 2, caption: '2', beginTime: '08:55', endTime: '09:40', subject: 'IVT', subjectName: 'Informatika', room: 'PC1', group: '1. sk', teacher: 'Ing. Jakub Procházka', theme: 'Počítačové sítě a protokol HTTP' },
            { hour: 3, caption: '3', beginTime: '10:00', endTime: '10:45', subject: 'MA', subjectName: 'Matematika', room: 'U204', teacher: 'Mgr. Pavel Dvořák', theme: 'Čtvrtletní písemná práce' },
            { hour: 4, caption: '4', beginTime: '10:55', endTime: '11:40', subject: 'DE', subjectName: 'Dějepis', room: 'U112', teacher: 'Mgr. Karel Horák', theme: 'Druhá světová válka — klíčové bitvy' },
            { hour: 5, caption: '5', beginTime: '11:50', endTime: '12:35', subject: 'CJ', subjectName: 'Český jazyk a literatura', room: 'U301', teacher: 'PhDr. Eva Malá', theme: 'Rozbor uměleckého textu' }
        ],
        [
            { hour: 1, caption: '1', beginTime: '08:00', endTime: '08:45', subject: 'FY', subjectName: 'Fyzika', room: 'U105', teacher: 'RNDr. Jana Králová', theme: 'Opakování učiva před koncem pololetí' },
            { hour: 2, caption: '2', beginTime: '08:55', endTime: '09:40', subject: 'CJ', subjectName: 'Český jazyk a literatura', room: 'U301', teacher: 'PhDr. Eva Malá', theme: 'Prezentace čtenářských deníků' },
            { hour: 3, caption: '3', beginTime: '10:00', endTime: '10:45', subject: 'AJ', subjectName: 'Anglický jazyk', room: 'J12', teacher: 'Mgr. Tomáš Veselý', theme: 'Poslech a konverzace' },
            { hour: 4, caption: '4', beginTime: '10:55', endTime: '11:40', subject: 'TH', subjectName: 'Třídnická hodina', room: 'U204', teacher: 'Mgr. Pavel Dvořák', theme: 'Organizační záležitosti třídy' }
        ]
    ];

    const isDynamicWeek = variant !== 'permanent' && weekIndex !== 0;
    const weekSeed = weekIndex * 37 + 101;
    const subDay = seededInt(weekSeed + 3, 5);
    const roomDay = (subDay + 1 + seededInt(weekSeed + 7, 3)) % 5;
    const cancelDay = (roomDay + 1 + seededInt(weekSeed + 11, 2)) % 5;
    const noticeDay = seededInt(weekSeed + 19, 5);
    const hasSpecialHoliday = isDynamicWeek && Math.abs(weekIndex) % 4 === 3;
    const holidayDay = seededInt(weekSeed + 23, 5);

    return dayNames.map((dayName, idx) => {
        const d = addDays(monday, idx);
        const iso = toIsoDate(d);
        const isPastDay = variant !== 'permanent' && iso < todayIso;
        const isToday = variant !== 'permanent' && iso === todayIso;

        if (hasSpecialHoliday && idx === holidayDay) {
            return {
                date: `${iso}T00:00:00`,
                dayName,
                dayNumber: String(d.getDate()),
                isHoliday: true,
                description: weekIndex > 0 ? 'Ředitelské volno' : 'Projektový den',
                hours: []
            };
        }

        const dayHours = baseSchedules[idx].map((h, hIdx) => {
            const copy = { ...h };
            if (copy.teacher && !copy.teacherName) {
                copy.teacherName = copy.teacher;
                copy.teacher = teacherAbbrev(copy.teacherName);
            }
            if (variant === 'permanent') {
                delete copy.change;
                delete copy.notice;
                copy.recorded = false;
                copy.theme = '';
                return copy;
            }

            if (copy.isEmpty) {
                copy.recorded = false;
                copy.theme = '';
                return copy;
            }

            if (isDynamicWeek) {
                delete copy.change;
                delete copy.notice;

                const themes = SUBJECT_THEMES[copy.subject];
                if (themes && themes.length > 0) {
                    const themeIdx = seededInt(weekSeed + idx * 13 + hIdx * 7, themes.length);
                    copy.theme = themes[themeIdx];
                }

                if (idx === subDay && hIdx === seededInt(weekSeed + 31, Math.max(1, baseSchedules[idx].length - 1))) {
                    const subTeacher = SUBSTITUTE_TEACHERS[seededInt(weekSeed + 41, SUBSTITUTE_TEACHERS.length)];
                    copy.teacherName = subTeacher;
                    copy.teacher = teacherAbbrev(subTeacher);
                    copy.change = {
                        ChangeType: 'Substitution',
                        TypeName: 'Suplování',
                        Description: `Supluje ${subTeacher}`
                    };
                } else if (idx === roomDay && hIdx === seededInt(weekSeed + 47, Math.max(1, baseSchedules[idx].length - 1))) {
                    const newRoom = ALT_ROOMS[seededInt(weekSeed + 53, ALT_ROOMS.length)];
                    const oldRoom = copy.room;
                    copy.room = newRoom;
                    copy.change = {
                        ChangeType: 'RoomChange',
                        TypeName: 'Změna učebny',
                        Description: `Přesun z ${oldRoom} do ${newRoom}`
                    };
                } else if (idx === cancelDay && hIdx === baseSchedules[idx].length - 1) {
                    copy.change = {
                        ChangeType: 'Canceled',
                        TypeName: 'Odpadá',
                        Description: 'Odpadá — změna v rozvrhu'
                    };
                }

                if (idx === noticeDay && hIdx === 1 && !copy.change) {
                    copy.notice = DEMO_NOTICES[seededInt(weekSeed + 61, DEMO_NOTICES.length)];
                }
            }

            const isCanceled = copy.change?.ChangeType === 'Canceled';
            const isRecorded = !isCanceled && (isPastDay || (isToday && nowMinutes >= toMinutes(copy.beginTime)));
            copy.recorded = isRecorded;
            if (!isRecorded) {
                copy.theme = '';
            } else if (!copy.theme) {
                const themes = SUBJECT_THEMES[copy.subject];
                if (themes && themes.length > 0) {
                    copy.theme = themes[seededInt(weekSeed + idx * 13 + hIdx * 7, themes.length)];
                }
            }

            return copy;
        });

        return {
            date: variant === 'permanent' ? null : `${iso}T00:00:00`,
            dayName,
            dayNumber: variant === 'permanent' ? null : String(d.getDate()),
            isHoliday: false,
            description: '',
            hours: dayHours
        };
    });
}

export function buildDemoWeekTimetable(
    weekOffsetDays: number,
    type: 'actual' | 'permanent' = 'actual',
    now = new Date()
) {
    const baseMonday = getMondayOfWeek(now);
    const targetMonday = type === 'permanent' ? baseMonday : addDays(baseMonday, weekOffsetDays);
    const weekIndex = Math.round(weekOffsetDays / 7);
    const variant =
        type === 'permanent'
            ? 'permanent'
            : weekOffsetDays === 0
              ? 'current'
              : weekOffsetDays > 0
                ? 'next'
                : 'prev';
    return buildWeekTimetable(targetMonday, variant, weekIndex, now);
}

export function buildDemoTransitConnections(
    mode: 'morning' | 'after_school' | 'now',
    fromStop: DemoTransitStop,
    toStop: DemoTransitStop,
    nowMs = Date.now()
) {
    const startName = mode === 'morning' ? toStop.name : fromStop.name;
    const endName = mode === 'morning' ? fromStop.name : toStop.name;

    const atMin = (offsetMin: number) => new Date(nowMs + offsetMin * 60000).toISOString();

    return [
        {
            startTime: atMin(6),
            firstBoardTime: atMin(6),
            endTime: atMin(21),
            durationMin: 15,
            transfers: 0,
            summaryLines: ['Bus 14'],
            legs: [
                {
                    isWalk: false,
                    line: 'Bus 14',
                    from: startName,
                    to: endName,
                    startTime: atMin(6),
                    endTime: atMin(21),
                    delayMin: 2,
                    track: '1',
                    headsign: endName,
                    agencyName: 'Dopravní podnik města',
                    intermediateStops: [
                        { time: atMin(9), name: 'Sportovní hala' },
                        { time: atMin(13), name: 'Poliklinika' },
                        { time: atMin(17), name: 'Náměstí Míru' }
                    ]
                }
            ]
        },
        {
            startTime: atMin(18),
            firstBoardTime: atMin(18),
            endTime: atMin(37),
            durationMin: 19,
            transfers: 1,
            summaryLines: ['Bus 21', 'Tram 2'],
            legs: [
                {
                    isWalk: false,
                    line: 'Bus 21',
                    from: startName,
                    to: 'Náměstí Míru',
                    startTime: atMin(18),
                    endTime: atMin(26),
                    delayMin: 0,
                    track: '2',
                    headsign: 'Sídliště Sever',
                    agencyName: 'Dopravní podnik města',
                    intermediateStops: [{ time: atMin(22), name: 'Poliklinika' }]
                },
                {
                    isWalk: true,
                    from: 'Náměstí Míru (bus)',
                    to: 'Náměstí Míru (tram)',
                    startTime: atMin(26),
                    endTime: atMin(29),
                    distanceM: 120
                },
                {
                    isWalk: false,
                    line: 'Tram 2',
                    from: 'Náměstí Míru',
                    to: endName,
                    startTime: atMin(29),
                    endTime: atMin(37),
                    delayMin: 0,
                    track: 'A',
                    headsign: endName,
                    agencyName: 'Dopravní podnik města',
                    intermediateStops: [{ time: atMin(33), name: 'Divadlo' }]
                }
            ]
        },
        {
            startTime: atMin(34),
            firstBoardTime: atMin(34),
            endTime: atMin(48),
            durationMin: 14,
            transfers: 0,
            summaryLines: ['Os 5412'],
            legs: [
                {
                    isWalk: false,
                    line: 'Os 5412',
                    from: `${startName} zast.`,
                    to: endName,
                    startTime: atMin(34),
                    endTime: atMin(48),
                    delayMin: 0,
                    track: '1. nást.',
                    headsign: 'Hlavní nádraží',
                    agencyName: 'České dráhy',
                    intermediateStops: [{ time: atMin(41), name: 'Město střed' }]
                }
            ]
        }
    ];
}

export function buildDemoDataset(now = new Date()) {
    const monday = getMondayOfWeek(now);
    const today = addDays(now, 0);
    const yesterday = addDays(now, -1);
    const twoDaysAgo = addDays(now, -2);
    const tomorrow = addDays(now, 1);
    const plus2 = addDays(now, 2);
    const plus4 = addDays(now, 4);

    const dayIdx = today.getDay() === 0 || today.getDay() === 6 ? 1 : today.getDay() - 1;
    const weekDates = [0, 1, 2, 3, 4].map((i) => addDays(monday, i));

    const timetables: Record<string, any> = {
        actual_0: buildWeekTimetable(monday, 'current'),
        permanent: buildWeekTimetable(monday, 'permanent')
    };

    const stravaMenu: Record<string, any[]> = {};
    const mainDishPairs = [
        ['Kuřecí přírodní řízek, bramborová kaše', 'Špagety aglio olio s parmazánem'],
        ['Hovězí guláš, houskový knedlík', 'Zeleninové rizoto s bylinkami'],
        ['Smažený květák, vařený brambor, tatarská omáčka', 'Pečený losos, kuskus se zeleninou'],
        ['Vepřová panenka na pepři, šťouchané brambory', 'Čočkový dhal s rýží basmati'],
        ['Šunkofleky, okurkový salát', 'Ovocné knedlíky s tvarohem a máslem']
    ];
    const soups = [
        'Hovězí vývar s nudlemi A: 1,3,9',
        'Bramboračka s houbami A: 1,9',
        'Rajská polévka s rýží A: 1',
        'Květáková polévka A: 1,7',
        'Česnečka s krutony A: 1,3,7'
    ];

    weekDates.forEach((d, idx) => {
        const datum = toCzechDotDate(d);
        const [m1, m2] = mainDishPairs[idx];
        const orderedFirst = idx >= dayIdx ? 1 : 1;
        stravaMenu[`table${idx}`] = [
            {
                veta: `demo-s-${idx}`,
                datum,
                druh: 'P',
                druh_popis: 'Polévka',
                nazev: soups[idx],
                cena: '0,00',
                pocet: 1,
                omezeniObj: { zm: 'I', obj: 'I' }
            },
            {
                veta: `demo-m1-${idx}`,
                datum,
                druh: 'O1',
                druh_popis: 'Oběd 1',
                nazev: `${m1} A: 1,3,7`,
                cena: '76,00',
                pocet: orderedFirst,
                omezeniObj: { zm: 'O', obj: 'O' }
            },
            {
                veta: `demo-m2-${idx}`,
                datum,
                druh: 'O2',
                druh_popis: 'Oběd 2',
                nazev: `${m2} A: 1,7`,
                cena: '64,00',
                pocet: 0,
                omezeniObj: { zm: 'O', obj: 'O' }
            }
        ];
    });

    const fromStop = { id: 'demo_school', name: 'Gymnázium' };
    const toStop = { id: 'demo_home', name: 'Hlavní nádraží' };

    return {
        storedAccounts: [
            {
                id: 'demo::tereza',
                baseUrl: 'https://demo.bakalari.cz',
                username: 'tereza.novotna',
                name: 'Tereza Novotná',
                className: '3.B',
                provider: 'bakalari'
            }
        ],
        activeAccountId: 'demo::tereza',
        centralUser: {
            id: 'demo-user',
            username: 'tereza',
            email: 'tereza@studentplus.demo',
            displayName: 'Tereza Novotná',
            emailVerified: true
        },
        timetables,
        completedTasks: ['demo-hw-done'],
        noticeboardMessages: [
            {
                id: 'demo-nb-1',
                subject: 'Sbírka učebnic a vánoční burza',
                sender: 'Školní parlament',
                date: twoDaysAgo.toISOString(),
                text: '<p>Ve čtvrtek od 13:00 proběhne v aule tradiční burza učebnic pro vyšší ročníky a společné posezení.</p>',
                unread: false,
                attachments: []
            }
        ],
        teachingHistory: {
            Matematika: [
                { date: yesterday.toISOString(), theme: 'Kvadratické rovnice s parametrem — diskriminant a počet kořenů' },
                { date: addDays(now, -4).toISOString(), theme: 'Lineární a kvadratické nerovnice v součinu' }
            ],
            Fyzika: [
                { date: yesterday.toISOString(), theme: 'Faradayův zákon elektromagnetické indukce' },
                { date: addDays(now, -5).toISOString(), theme: 'Magnetické pole vodiče s proudem' }
            ],
            'Český jazyk a literatura': [
                { date: twoDaysAgo.toISOString(), theme: 'Karel Čapek: Bílá nemoc — rozbor dramatu' },
                { date: addDays(now, -6).toISOString(), theme: 'Meziválečná česká próza a demokratický proud' }
            ],
            Informatika: [
                { date: twoDaysAgo.toISOString(), theme: 'Návrh relačního schématu a primární/cizí klíče v SQL' }
            ]
        },
        data: {
            user: {
                displayName: '3.B Tereza Novotná',
                FullName: '3.B Tereza Novotná',
                Class: { Abbrev: '3.B' },
                UserType: 'student'
            },
            timetable: timetables.actual_0,
            marks: [
                {
                    subjectName: 'Matematika',
                    subjectAbbrev: 'MA',
                    marks: [
                        { grade: '1', desc: 'Čtvrtletní písemná práce', caption: 'Čtvrtletní písemná práce', weight: 8, date: yesterday.toISOString(), isPoints: false },
                        { grade: '2', desc: 'Kvadratické funkce', caption: 'Kvadratické funkce', weight: 4, date: addDays(now, -8).toISOString(), isPoints: false },
                        { grade: '1-', desc: 'Domácí příprava', caption: 'Domácí příprava', weight: 3, date: addDays(now, -16).toISOString(), isPoints: false }
                    ]
                },
                {
                    subjectName: 'Fyzika',
                    subjectAbbrev: 'FY',
                    marks: [
                        { grade: '2', desc: 'Magnetické pole — test', caption: 'Magnetické pole — test', weight: 6, date: twoDaysAgo.toISOString(), isPoints: false },
                        { grade: '1', desc: 'Laboratorní protokol', caption: 'Laboratorní protokol', weight: 3, date: addDays(now, -12).toISOString(), isPoints: false }
                    ]
                },
                {
                    subjectName: 'Český jazyk a literatura',
                    subjectAbbrev: 'CJ',
                    marks: [
                        { grade: '1', desc: 'Slohová práce — úvaha', caption: 'Slohová práce — úvaha', weight: 5, date: addDays(now, -5).toISOString(), isPoints: false },
                        { grade: '2-', desc: 'Pravopisné cvičení', caption: 'Pravopisné cvičení', weight: 4, date: addDays(now, -15).toISOString(), isPoints: false }
                    ]
                },
                {
                    subjectName: 'Anglický jazyk',
                    subjectAbbrev: 'AJ',
                    marks: [
                        { grade: '1', desc: 'Speaking — prezentace', caption: 'Speaking — prezentace', weight: 5, date: addDays(now, -6).toISOString(), isPoints: false },
                        { grade: '1', desc: 'Slovíčka Unit 4', caption: 'Slovíčka Unit 4', weight: 3, date: addDays(now, -14).toISOString(), isPoints: false }
                    ]
                },
                {
                    subjectName: 'Informatika',
                    subjectAbbrev: 'IVT',
                    marks: [
                        { grade: '1', desc: 'Webový projekt', caption: 'Webový projekt', weight: 6, date: addDays(now, -9).toISOString(), isPoints: false },
                        { grade: '1', desc: 'SQL dotazy', caption: 'SQL dotazy', weight: 4, date: addDays(now, -18).toISOString(), isPoints: false }
                    ]
                },
                {
                    subjectName: 'Dějepis',
                    subjectAbbrev: 'DE',
                    marks: [
                        { grade: '2', desc: 'Ústní zkoušení — 1. republika', caption: 'Ústní zkoušení — 1. republika', weight: 5, date: addDays(now, -7).toISOString(), isPoints: false },
                        { grade: '1', desc: 'Referát', caption: 'Referát', weight: 2, date: addDays(now, -20).toISOString(), isPoints: false }
                    ]
                }
            ],
            certificates: [
                {
                    grade: '2',
                    semester: '2',
                    schoolYear: '2025/2026',
                    average: '1.18',
                    achievement: 'Prospěla s vyznamenáním',
                    date: '2026-06-28T00:00:00',
                    marks: [
                        { subject: 'Český jazyk a literatura', grade: '1' },
                        { subject: 'Anglický jazyk', grade: '1' },
                        { subject: 'Matematika', grade: '1' },
                        { subject: 'Fyzika', grade: '2' },
                        { subject: 'Informatika', grade: '1' },
                        { subject: 'Dějepis', grade: '1' }
                    ]
                },
                {
                    grade: '2',
                    semester: '1',
                    schoolYear: '2025/2026',
                    average: '1.33',
                    achievement: 'Prospěla s vyznamenáním',
                    date: '2026-01-30T00:00:00',
                    marks: [
                        { subject: 'Český jazyk a literatura', grade: '2' },
                        { subject: 'Anglický jazyk', grade: '1' },
                        { subject: 'Matematika', grade: '1' },
                        { subject: 'Fyzika', grade: '2' },
                        { subject: 'Informatika', grade: '1' },
                        { subject: 'Dějepis', grade: '1' }
                    ]
                }
            ],
            homeworksList: [
                {
                    id: 'demo-hw-1',
                    subject: 'Matematika',
                    text: 'Pracovní list — kvadratické nerovnice (cvičení 1 až 6 do sešitu).',
                    deadline: tomorrow.toISOString(),
                    attachments: []
                },
                {
                    id: 'demo-hw-2',
                    subject: 'Český jazyk a literatura',
                    text: 'Přečíst 2. dějství Bílé nemoci a připravit si stručný rozbor postav.',
                    deadline: plus2.toISOString(),
                    attachments: []
                },
                {
                    id: 'demo-hw-3',
                    subject: 'Anglický jazyk',
                    text: 'Esej 180 slov na téma Modern learning tools.',
                    deadline: plus4.toISOString(),
                    attachments: []
                },
                {
                    id: 'demo-hw-done',
                    subject: 'Informatika',
                    text: 'Odevzdat ER diagram pro školní databázi.',
                    deadline: today.toISOString(),
                    attachments: []
                }
            ],
            messages: [
                {
                    id: 'demo-msg-1',
                    subject: 'Ředitelské volno a zkrácená výuka v pátek',
                    sender: 'RNDr. Martin Svoboda · Ředitelství',
                    date: today.toISOString(),
                    unread: true,
                    canConfirm: true,
                    confirmed: false,
                    text: '<p>Vážení studenti a rodiče,</p><p>z organizačních důvodů bude v pátek po 4. vyučovací hodině ukončeno vyučování. Školní jídelna vydává obědy od 11:30 do 13:00.</p>',
                    attachments: []
                },
                {
                    id: 'demo-msg-2',
                    subject: 'Změna učebny — Fyzika 2. hodinu',
                    sender: 'RNDr. Jana Králová',
                    date: yesterday.toISOString(),
                    unread: true,
                    canConfirm: false,
                    confirmed: false,
                    text: '<p>Pondělní 2. hodina fyziky (měření elektromagnetické indukce) proběhne mimořádně v laboratoři <strong>Lab 2</strong> místo U105. Přineste si protokoly.</p>',
                    attachments: []
                },
                {
                    id: 'demo-msg-3',
                    subject: 'Informace k lyžařskému kurzu',
                    sender: 'Mgr. Lukáš Beneš',
                    date: addDays(now, -4).toISOString(),
                    unread: false,
                    canConfirm: false,
                    confirmed: true,
                    text: '<p>Prosíme o doplnění potvrzení o seřízení vázání do 10. ledna. Seznam doporučeného vybavení zůstává stejný.</p>',
                    attachments: []
                }
            ],
            sentMessages: [
                {
                    id: 'demo-sent-1',
                    subject: 'OMLUVENKA — absence ze zdravotních důvodů',
                    receiver: 'Mgr. Pavel Dvořák',
                    date: addDays(now, -7).toISOString(),
                    text: '<p>Dobrý den, omlouvám svou včerejší neúčast na vyučování z důvodu návštěvy lékaře.</p>',
                    attachments: []
                }
            ],
            messageTypes: [
                {
                    Code: 'OBECNA',
                    Abbreviation: 'OB',
                    Name: 'Obecná zpráva',
                    RecipientsTypes: [
                        {
                            Code: 'U',
                            Name: 'Učitelé',
                            Recipients: [
                                { Code: 'U1', Name: 'Mgr. Pavel Dvořák (třídní)', DisplayName: 'Mgr. Pavel Dvořák', IsDefault: true },
                                { Code: 'U2', Name: 'RNDr. Jana Králová', DisplayName: 'RNDr. Jana Králová' },
                                { Code: 'U3', Name: 'PhDr. Eva Malá', DisplayName: 'PhDr. Eva Malá' }
                            ]
                        }
                    ]
                },
                {
                    Code: 'OMLUV',
                    Abbreviation: 'OMLUV',
                    Name: 'Omluvenka',
                    RecipientsTypes: [
                        {
                            Code: 'U',
                            Name: 'Třídní učitel',
                            Recipients: [
                                { Code: 'U1', Name: 'Mgr. Pavel Dvořák', DisplayName: 'Mgr. Pavel Dvořák', IsDefault: true }
                            ]
                        }
                    ]
                }
            ],
            absence: {
                percentageThreshold: 0.25,
                absences: [
                    {
                        Date: addDays(now, -7).toISOString(),
                        Ok: 4,
                        Missed: 0,
                        Unsolved: 0,
                        Late: 0,
                        Soon: 0,
                        School: 0,
                        DistanceTeaching: 0
                    },
                    {
                        Date: addDays(now, -12).toISOString(),
                        Ok: 0,
                        Missed: 0,
                        Unsolved: 0,
                        Late: 1,
                        Soon: 0,
                        School: 0,
                        DistanceTeaching: 0
                    }
                ],
                dailyDetails: [
                    {
                        date: toIsoDate(addDays(now, -7)),
                        lessons: [
                            { date: toIsoDate(addDays(now, -7)), hourCaption: '1', timeRange: '08:00–08:45', subjectName: 'Matematika', subjectAbbrev: 'MA', absentType: 'Ok', reason: 'Lékař', isOk: true, isMissed: false, isUnsolved: false, isLate: false, isSoon: false, isSchool: false, isPresent: false },
                            { date: toIsoDate(addDays(now, -7)), hourCaption: '2', timeRange: '08:55–09:40', subjectName: 'Fyzika', subjectAbbrev: 'FY', absentType: 'Ok', reason: 'Lékař', isOk: true, isMissed: false, isUnsolved: false, isLate: false, isSoon: false, isSchool: false, isPresent: false },
                            { date: toIsoDate(addDays(now, -7)), hourCaption: '3', timeRange: '10:00–10:45', subjectName: 'Český jazyk', subjectAbbrev: 'CJ', absentType: 'Ok', reason: 'Lékař', isOk: true, isMissed: false, isUnsolved: false, isLate: false, isSoon: false, isSchool: false, isPresent: false },
                            { date: toIsoDate(addDays(now, -7)), hourCaption: '4', timeRange: '10:55–11:40', subjectName: 'Anglický jazyk', subjectAbbrev: 'AJ', absentType: 'Ok', reason: 'Lékař', isOk: true, isMissed: false, isUnsolved: false, isLate: false, isSoon: false, isSchool: false, isPresent: false }
                        ]
                    },
                    {
                        date: toIsoDate(addDays(now, -12)),
                        lessons: [
                            { date: toIsoDate(addDays(now, -12)), hourCaption: '1', timeRange: '08:00–08:45', subjectName: 'Dějepis', subjectAbbrev: 'DE', absentType: 'Late', reason: 'Zpoždění spoje', isOk: false, isMissed: false, isUnsolved: false, isLate: true, isSoon: false, isSchool: false, isPresent: false }
                        ]
                    }
                ],
                absencesPerSubject: [
                    { SubjectName: 'Matematika', LessonsCount: 44, Base: 2, Late: 0, School: 0, Soon: 0 },
                    { SubjectName: 'Fyzika', LessonsCount: 28, Base: 2, Late: 0, School: 0, Soon: 0 },
                    { SubjectName: 'Český jazyk a literatura', LessonsCount: 40, Base: 1, Late: 0, School: 0, Soon: 0 },
                    { SubjectName: 'Anglický jazyk', LessonsCount: 40, Base: 1, Late: 0, School: 0, Soon: 0 },
                    { SubjectName: 'Dějepis', LessonsCount: 24, Base: 0, Late: 1, School: 0, Soon: 0 },
                    { SubjectName: 'Informatika', LessonsCount: 24, Base: 0, Late: 0, School: 0, Soon: 0 }
                ]
            },
            measures: [
                {
                    TypeId: 'P',
                    TypeLabel: 'Pochvala třídního učitele',
                    Date: addDays(now, -14).toISOString(),
                    Text: '<p>Za vzornou reprezentaci školy v krajském kole matematické olympiády a pomoc při dni otevřených dveří.</p>'
                }
            ]
        },
        stravaData: {
            user: {
                nazevJidelny: 'Školní jídelna Gymnázium',
                jmeno: 'Tereza Novotná',
                cislo: '4821',
                konto: '642,00',
                hasKonto: true
            },
            menu: stravaMenu
        },
        transitConfig: {
            enabled: true,
            fromStop,
            toStop,
            useTimetableEnd: true,
            lunchMinutes: 25,
            customEndTimes: { '1': '13:30', '2': '13:30', '3': '14:25', '4': '13:30', '5': '11:40' },
            morningEnabled: true,
            morningBufferMinutes: 10,
            morningFallbackTime: '08:00',
            defaultMode: 'after_school' as const,
            eveningSwitchMinutes: 90,
            maxTransfers: -1,
            maxResults: 4,
            transportModes: 'all' as const,
            skipLunchOnAfternoon: true,
            afternoonBufferMinutes: 10,
            noLunchDays: ['5']
        },
        initialTransitConnections: buildDemoTransitConnections('after_school', fromStop, toStop, now.getTime())
    };
}

export function buildDemoQeroDataset(now = new Date()) {
    const minsAgo = (m: number) => new Date(now.getTime() - m * 60_000).toISOString();

    const user = {
        id: 'demo-qero-me',
        name: 'Tereza',
        avatarUrl: null,
        bannerUrl: null,
        badges: [],
        memberSince: '2025-09-01T08:00:00.000Z',
        status: 'ONLINE' as const,
        statusText: '3.B · připravuji se na fyziku',
        deleted: false,
        friendCode: 'TEREZA-3B'
    };

    const contacts = [
        {
            id: 'demo-c-matej',
            userId: 'demo-u-matej',
            name: 'Matěj Novák',
            avatarUrl: null,
            bannerUrl: null,
            badges: [],
            memberSince: '2025-09-01T08:00:00.000Z',
            status: 'ONLINE' as const,
            statusText: 'Na obědě v jídelně',
            blocked: false,
            blockedMe: false,
            removed: false,
            removedMe: false,
            deleted: false
        },
        {
            id: 'demo-c-klara',
            userId: 'demo-u-klara',
            name: 'Klára Dvořáková',
            avatarUrl: null,
            bannerUrl: null,
            badges: [],
            memberSince: '2025-09-02T08:00:00.000Z',
            status: 'ONLINE' as const,
            statusText: 'Učím se chemii',
            blocked: false,
            blockedMe: false,
            removed: false,
            removedMe: false,
            deleted: false
        },
        {
            id: 'demo-c-jakub',
            userId: 'demo-u-jakub',
            name: 'Jakub Svoboda',
            avatarUrl: null,
            bannerUrl: null,
            badges: [],
            memberSince: '2025-09-05T08:00:00.000Z',
            status: 'AWAY' as const,
            statusText: 'Na kroužku programování',
            blocked: false,
            blockedMe: false,
            removed: false,
            removedMe: false,
            deleted: false
        }
    ];

    const chats = [
        {
            id: 'demo-ch-matej-general',
            contactId: 'demo-c-matej',
            name: 'general',
            global: true,
            unread: 1,
            icon: null
        },
        {
            id: 'demo-ch-matej-ma',
            contactId: 'demo-c-matej',
            name: 'matematika',
            global: false,
            unread: 0,
            icon: null
        },
        {
            id: 'demo-ch-klara-general',
            contactId: 'demo-c-klara',
            name: 'general',
            global: true,
            unread: 1,
            icon: null
        },
        {
            id: 'demo-ch-klara-ch',
            contactId: 'demo-c-klara',
            name: 'chemie',
            global: false,
            unread: 0,
            icon: null
        },
        {
            id: 'demo-ch-jakub-general',
            contactId: 'demo-c-jakub',
            name: 'general',
            global: true,
            unread: 0,
            icon: null
        }
    ];

    const messagesByChat: Record<string, any[]> = {
        'demo-ch-matej-general': [
            {
                id: 'demo-m-1',
                replyTo: null,
                authorId: 'demo-u-matej',
                text: 'Ahoj! Viděla jsi, že máme dneska fyziku přesunutou do Lab 2?',
                createdAt: minsAgo(42),
                edited: false
            },
            {
                id: 'demo-m-2',
                replyTo: null,
                authorId: 'demo-qero-me',
                text: 'Jojo, přišla mi hned notifikace ze Student+ 🙌',
                createdAt: minsAgo(38),
                edited: false
            },
            {
                id: 'demo-m-3',
                replyTo: null,
                authorId: 'demo-u-matej',
                text: 'Super, beru i protokol z minulého měření. Sejdeme se před učebnou?',
                createdAt: minsAgo(12),
                edited: false
            }
        ],
        'demo-ch-matej-ma': [
            {
                id: 'demo-m-4',
                replyTo: null,
                authorId: 'demo-u-matej',
                text: 'U toho třetího příkladu na kvadratické rovnice mi vyšel diskriminant D = 16.',
                createdAt: minsAgo(95),
                edited: false
            },
            {
                id: 'demo-m-5',
                replyTo: null,
                authorId: 'demo-qero-me',
                text: 'Mně taky! Takže kořeny jsou 3 a -1.',
                createdAt: minsAgo(88),
                edited: false
            }
        ],
        'demo-ch-klara-general': [
            {
                id: 'demo-m-6',
                replyTo: null,
                authorId: 'demo-u-klara',
                text: 'Ahoj, jdeš dneska na oběd hned po páté hodině?',
                createdAt: minsAgo(24),
                edited: false
            },
            {
                id: 'demo-m-7',
                replyTo: null,
                authorId: 'demo-qero-me',
                text: 'Jo, mám objednaný řízek s kaší, tak pak můžu hned na bus.',
                createdAt: minsAgo(19),
                edited: false
            },
            {
                id: 'demo-m-8',
                replyTo: null,
                authorId: 'demo-u-klara',
                text: 'Pecka, počkám u šaten!',
                createdAt: minsAgo(7),
                edited: false
            }
        ],
        'demo-ch-klara-ch': [
            {
                id: 'demo-m-9',
                replyTo: null,
                authorId: 'demo-u-klara',
                text: 'Posílám shrnutí karboxylových kyselin na zítřejší písemku: mravenčí, octová, máselná…',
                createdAt: minsAgo(140),
                edited: false
            }
        ],
        'demo-ch-jakub-general': [
            {
                id: 'demo-m-10',
                replyTo: null,
                authorId: 'demo-u-jakub',
                text: 'Čau, už máš hotový ten SQL úkol z informatiky?',
                createdAt: minsAgo(180),
                edited: false
            },
            {
                id: 'demo-m-11',
                replyTo: null,
                authorId: 'demo-qero-me',
                text: 'Už skoro, jen ještě dolaďuji JOIN přes dvě tabulky.',
                createdAt: minsAgo(172),
                edited: false
            }
        ]
    };

    const incomingRequests = [
        {
            id: 901,
            name: 'Lucie Černá',
            avatar: null,
            note: 'Ahoj, jsem ze 3.B!'
        }
    ];

    const autoReplies = [
        'Jasně, díky moc! 🙌',
        'Super, domluveno 👍',
        'Mrknu na to hned o přestávce.',
        'Díky, tohle mi fakt pomohlo!'
    ];

    return {
        user,
        contacts,
        chats,
        messagesByChat,
        incomingRequests,
        outgoingRequests: [] as any[],
        autoReplies
    };
}
