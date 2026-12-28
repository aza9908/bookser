/**
 * Every word of the clear path (sign-in → child → code → first phrase → tale → coins → menu), in the three
 * app languages. Short, plain labels; the child is addressed without past-tense «ты» verbs (gender unknown).
 */
import type { Language } from "@/lib/types";

const ruPlural = (n: number, one: string, few: string, many: string) => {
  const m10 = n % 10, m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? few : many;
};

const ru = {
  back: "Назад", next: "Дальше", later: "Потом", skip: "Пропустить", save: "Сохранить", close: "Закрыть", retry: "Ещё раз",
  menu: "Меню", home: "Дом", books: "Книги", rewards: "Награды", story: "История", parents: "Для родителей",
  language: "Язык", wait: "Открываем…", offline: "Нет связи. Проверьте интернет и попробуйте ещё раз.",
  coins: (n: number) => `${n} ${ruPlural(n, "монета", "монеты", "монет")}`,
  start: "Начать бесплатно", browser: "Работает прямо в браузере",
  signIn: {
    title: "Привет! Начнём с родителя", hint: "Нажмите одну кнопку. Пароль не нужен.",
    guest: "Попробовать без входа",
    parents: "Сначала войдите", parentsHint: "Одна кнопка, и раздел для родителей откроется. Всё прочитанное сохранится.",
  },
  save1: { title: "Сохраним твои монеты?", hint: "Позови маму или папу. Им нужно нажать одну кнопку." },
  owner: { title: "Чьи это монеты?", hint: "Выберите ребёнка, и монеты перейдут к нему.", other: "Другой ребёнок", done: "Монеты сохранены" },
  child: {
    title: "Кто будет читать?", edit: "Имя и возраст", name: "Имя ребёнка", age: "Сколько лет?",
    fit: (band: string) => `Подберём сказки для ${band}`, noName: "Напишите имя", taken: "Такое имя уже есть", step: (n: number, of: number) => `${n} из ${of}`,
  },
  code: {
    title: "Код только для вас", hint: "Ребёнок не откроет без него награды и оплату", fresh: "Новый код", freshHint: "Четыре цифры, которые знаете только вы",
    forget: "Забудете код: войдите в аккаунт ещё раз", saving: "Сохраняем…",
  },
  hello: { title: (name: string) => `${name}, теперь ты!`, lead: "Кто будет читать с тобой?", go: "Поехали!" },
  phrase: {
    text: "Я люблю читать!", say: "Прочитай мне вслух:", tap: "Нажми и читай", asking: "Разреши микрофон", listening: "Слушаю тебя",
    stuck: "Не расслышал. Нажми на слово", noMic: "Микрофон не включился. Читай и нажимай на слова", done: "Здорово! Я всё слышу",
    rule: "За каждую страницу монеты", go: "Читать сказку",
  },
  tour: [
    ["Это твой дом", "Тут всегда ждёт сказка. Теперь нажми «Книги»"],
    ["Это все сказки", "Выбирай любую. Теперь нажми «Награды»"],
    ["Это твои награды", "Монеты меняй на пламя и героев. А теперь домой!"],
  ],
  who: { title: "Кто читает?" },
  fire: {
    fresh: "Привет! Вот новая сказка", again: "Привет! Читаем дальше?", all: "Все сказки прочитаны! Читаем ещё раз?",
    page: (n: number, of: number) => `стр. ${n} из ${of}`, pages: (n: number) => `${n} ${ruPlural(n, "страница", "страницы", "страниц")}`,
    read: "Читать", more: "Читать дальше", choose: "Выбрать сказку", today: "Сегодня", minutes: (n: number, of: number) => `${n} из ${of} мин`, streak: "Подряд",
    days: (n: number) => `${n} ${ruPlural(n, "день", "дня", "дней")}`, talk: "Поговорить", fireOn: "Включить звук костра", fireOff: "Выключить звук костра", success: "Мои успехи",
    who: "Сменить читателя",
  },
  shelf: {
    title: "Что будем читать?", search: "Найти сказку", clear: "Очистить", none: "Такой сказки пока нет", noneHint: "Попробуй другое слово",
    tales: "Сказки", science: "Наука", mine: "Мои", forYou: "Для тебя", harder: "Посложнее", easier: "Попроще", started: "Продолжить", family: "Мои книги",
    read: "Читать", go: "Дальше", again: "Ещё раз", done: "Прочитано", pages: (n: number) => `${n} стр.`,
    ownTitle: "Есть любимая книга дома?", ownHint: "Сфотографируй страницы или загрузи PDF, и я прочитаю её вместе с тобой", photo: "Сфотографировать", pdf: "Загрузить PDF", more: "Добавить ещё книгу", photoShort: "Фото", manage: "Изменить или удалить", help: "Помоги выбрать",
    soon: "Тут скоро появятся сказки",
  },
  prizes: {
    title: "Награды", left: "Ещё", ready: "Можно открыть!", skins: "Bookser", heroes: "Герои", family: "От родителей",
    on: "Надето", wear: "Надеть", withMe: "Со мной", pick: "Выбрать", ask: "Попросить", waiting: "Ждём ответ", sure: "Точно?", gifts: "Подарки для Bookser", giftsHint: "Открываются за уровни",
    fresh: "Новый подарок!", bought: "У Bookser новое пламя!", hero: (name: string) => `${name} теперь с тобой!`, asked: "Попросили родителей", few: "Пока не хватает монет", fewHint: "Прочитай ещё одну сказку",
    noFamily: "Родители пока не добавили награды", noFamilyHint: "Попроси их открыть раздел для родителей", animals: "Друзья", more: "Ещё", arena: "Арена чтения", rating: "Рейтинг", cards: "Карточки", success: "Мои успехи",
    needParent: "Сначала пусть родитель войдёт в аккаунт",
  },
  page: { listen: "Слушать", stop: "Стоп" },
  finish: {
    title: "Сказка прочитана!", whole: "За всю сказку", part: "За это чтение", again: "Прочитали ещё раз!", next: "Дальше", retell: "Рассказать сказку Bookser", noNew: "За эту сказку монеты уже есть. Новая сказка принесёт ещё!",
    cap: "На сегодня монет хватит. Завтра будет больше!", saved: "Уже в кошельке", total: "Всего монет", left: (page: number) => `Место сохранено: страница ${page}`,
  },
  parent: {
    title: "Для родителей", add: "Добавить ребёнка", week: "Неделя", asks: "Ждут вашего ответа", report: "Отчёт о чтении", hard: "Трудные слова", hardNone: "Появятся после первой сказки",
    prizes: "Награды и цены", history: "История чтения", account: "Аккаунт и код", edit: "Имя и возраст", newCode: "Сменить код", arena: "Игра онлайн в арене", arenaHint: "Соперник видит только баллы", out: "Выйти", sureOut: "Точно выйти?", settings: "Язык, звук и тема", plan: "Подписка",
    codeSaved: "Новый код сохранён", saved: "Сохранено", coins: "Как даются монеты", signIn: "Войти в аккаунт",
    signInHint: "Чтобы чтение и монеты не потерялись, если телефон сменится.",
    minutes: (n: number) => ruPlural(n, "минута", "минуты", "минут"), words: (n: number) => ruPlural(n, "слово", "слова", "слов"), tales: (n: number) => ruPlural(n, "сказка", "сказки", "сказок"),
    quiet: "На этой неделе ещё не читали", allow: "Разрешить", notNow: "Не сейчас", allowed: "Награда разрешена", declined: "Ответили: не сейчас",
    kid: (name: string) => `${name}: имя и возраст`, less: "Дешевле", more: "Дороже", ready: "Можно добавить одним нажатием", own: "Своя награда", ownName: "Что подарите?", ownPrice: "Цена в монетах",
    photo: "Фото награды", icon: "Значок", addIt: "Добавить", remove: "Убрать", noPrizes: "Добавьте настоящую награду, и ребёнок будет копить на неё монеты.",
    install: "Иконка на экран", installHint: "Bookser будет открываться одним касанием, как приложение", installGo: "Поставить", installIos: "Нажмите «Поделиться» внизу экрана, потом «На экран „Домой“»",
    help: "Поддержка", codeAgain: "Войдите ещё раз, и придумаете новый код",
  },
};

type Copy = typeof ru;

const kk: Copy = {
  back: "Артқа", next: "Әрі қарай", later: "Кейін", skip: "Өткізу", save: "Сақтау", close: "Жабу", retry: "Қайталау",
  menu: "Мәзір", home: "Үй", books: "Кітаптар", rewards: "Сыйлықтар", story: "Хикая", parents: "Ата-анаға",
  language: "Тіл", wait: "Ашылуда…", offline: "Байланыс жоқ. Интернетті тексеріп, қайта көріңіз.",
  coins: n => `${n} монета`,
  start: "Тегін бастау", browser: "Браузерде бірден ашылады",
  signIn: {
    title: "Сәлем! Алдымен ата-ана кіреді", hint: "Бір батырманы басыңыз. Құпиясөз керек емес.",
    guest: "Кірмей байқап көру",
    parents: "Алдымен кіріңіз", parentsHint: "Бір батырма, сонда ата-ана бөлімі ашылады. Оқылғанның бәрі сақталады.",
  },
  save1: { title: "Монеталарыңды сақтаймыз ба?", hint: "Анаңды не әкеңді шақыр. Олар бір батырманы басса жеткілікті." },
  owner: { title: "Бұл кімнің монеталары?", hint: "Баланы таңдаңыз, монеталар соған өтеді.", other: "Басқа бала", done: "Монеталар сақталды" },
  child: {
    title: "Кім оқиды?", edit: "Аты мен жасы", name: "Баланың аты", age: "Неше жаста?",
    fit: band => `${band} арналған ертегілерді таңдаймыз`, noName: "Атын жазыңыз", taken: "Мұндай ат бар", step: (n, of) => `${n} / ${of}`,
  },
  code: {
    title: "Тек сізге арналған код", hint: "Бала сыйлықтар мен төлемді кодсыз аша алмайды", fresh: "Жаңа код", freshHint: "Тек сіз білетін төрт сан",
    forget: "Кодты ұмытсаңыз, аккаунтқа қайта кіріңіз", saving: "Сақталуда…",
  },
  hello: { title: name => `${name}, енді сен!`, lead: "Сенімен бірге кім оқиды?", go: "Кеттік!" },
  phrase: {
    text: "Мен оқығанды жақсы көремін!", say: "Маған дауыстап оқып бер:", tap: "Бас та, оқы", asking: "Микрофонға рұқсат бер", listening: "Сені тыңдап тұрмын",
    stuck: "Анық естімедім. Сөзді бас", noMic: "Микрофон қосылмады. Оқып, сөздерді басып отыр", done: "Керемет! Бәрін естіп тұрмын",
    rule: "Әр бет үшін монета беріледі", go: "Ертегі оқу",
  },
  tour: [
    ["Бұл сенің үйің", "Мұнда әрқашан ертегі күтіп тұрады. Енді «Кітаптар» батырмасын бас"],
    ["Мұнда барлық ертегі бар", "Қалағаныңды таңда. Енді «Сыйлықтар» батырмасын бас"],
    ["Бұл сенің сыйлықтарың", "Монетаны жалын мен кейіпкерлерге айырбаста. Енді үйге!"],
  ],
  who: { title: "Кім оқиды?" },
  fire: {
    fresh: "Сәлем! Міне, жаңа ертегі", again: "Сәлем! Әрі қарай оқимыз ба?", all: "Барлық ертегі оқылды! Тағы оқимыз ба?",
    page: (n, of) => `${of} беттің ${n}-беті`, pages: n => `${n} бет`,
    read: "Оқу", more: "Әрі қарай оқу", choose: "Ертегі таңдау", today: "Бүгін", minutes: (n, of) => `${n} / ${of} мин`, streak: "Қатарынан",
    days: n => `${n} күн`, talk: "Сөйлесу", fireOn: "От дыбысын қосу", fireOff: "От дыбысын өшіру", success: "Менің жетістігім",
    who: "Оқырманды ауыстыру",
  },
  shelf: {
    title: "Не оқимыз?", search: "Ертегі іздеу", clear: "Тазалау", none: "Мұндай ертегі әзірге жоқ", noneHint: "Басқа сөзбен іздеп көр",
    tales: "Ертегілер", science: "Ғылым", mine: "Менікі", forYou: "Саған арналған", harder: "Күрделірек", easier: "Оңайырақ", started: "Жалғастыру", family: "Менің кітаптарым",
    read: "Оқу", go: "Жалғасы", again: "Тағы оқу", done: "Оқылды", pages: n => `${n} бет`,
    ownTitle: "Үйде сүйікті кітабың бар ма?", ownHint: "Беттерін суретке түсір немесе PDF жүкте, бірге оқимыз", photo: "Суретке түсіру", pdf: "PDF жүктеу", more: "Тағы кітап қосу", photoShort: "Сурет", manage: "Өзгерту не өшіру", help: "Таңдауға көмектес",
    soon: "Мұнда жақында ертегілер шығады",
  },
  prizes: {
    title: "Сыйлықтар", left: "Тағы", ready: "Ашуға болады!", skins: "Bookser", heroes: "Кейіпкерлер", family: "Ата-анадан",
    on: "Киілген", wear: "Кию", withMe: "Менімен", pick: "Таңдау", ask: "Сұрау", waiting: "Жауап күтудеміз", sure: "Анық па?", gifts: "Bookser-ге сыйлықтар", giftsHint: "Деңгей өскенде ашылады",
    fresh: "Жаңа сыйлық!", bought: "Bookser-дің жаңа жалыны бар!", hero: name => `${name} енді сенімен!`, asked: "Ата-анаңнан сұрадық", few: "Монета әзірге жетпейді", fewHint: "Тағы бір ертегі оқы",
    noFamily: "Ата-анаң әзірге сыйлық қоспаған", noFamilyHint: "Ата-ана бөлімін ашуын сұра", animals: "Достар", more: "Тағы", arena: "Оқу сайысы", rating: "Рейтинг", cards: "Карточкалар", success: "Менің жетістігім",
    needParent: "Алдымен ата-анаң аккаунтқа кірсін",
  },
  page: { listen: "Тыңдау", stop: "Тоқтату" },
  finish: {
    title: "Ертегі оқылды!", whole: "Бүкіл ертегі үшін", part: "Осы оқу үшін", again: "Тағы бір рет оқыдық!", next: "Әрі қарай", retell: "Ертегіні Bookser-ге айтып беру", noNew: "Бұл ертегі үшін монета берілген. Жаңа ертегі тағы әкеледі!",
    cap: "Бүгінге монета жетеді. Ертең тағы болады!", saved: "Әмиянда", total: "Барлық монета", left: page => `Орның сақталды: ${page}-бет`,
  },
  parent: {
    title: "Ата-анаға", add: "Бала қосу", week: "Апта", asks: "Жауабыңызды күтіп тұр", report: "Оқу есебі", hard: "Қиын сөздер", hardNone: "Алғашқы ертегіден кейін шығады",
    prizes: "Сыйлықтар мен баға", history: "Оқу тарихы", account: "Аккаунт пен код", edit: "Аты мен жасы", newCode: "Кодты ауыстыру", arena: "Сайыста онлайн ойнау", arenaHint: "Қарсылас тек ұпайларды көреді", out: "Шығу", sureOut: "Шынымен шығасыз ба?", settings: "Тіл, дыбыс және түс", plan: "Жазылым",
    codeSaved: "Жаңа код сақталды", saved: "Сақталды", coins: "Монета қалай беріледі", signIn: "Аккаунтқа кіру",
    signInHint: "Телефон ауысса да, оқылғаны мен монеталар жоғалмайды.",
    minutes: () => "минут", words: () => "сөз", tales: () => "ертегі",
    quiet: "Бұл аптада әлі оқыған жоқ", allow: "Рұқсат беру", notNow: "Кейін", allowed: "Сыйлыққа рұқсат берілді", declined: "Әзірге болмайды деп жауап бердік",
    kid: name => `${name}: аты мен жасы`, less: "Арзандату", more: "Қымбаттату", ready: "Бір рет басып қосуға болады", own: "Өз сыйлығыңыз", ownName: "Не сыйлайсыз?", ownPrice: "Бағасы, монета",
    photo: "Сыйлық суреті", icon: "Белгі", addIt: "Қосу", remove: "Алып тастау", noPrizes: "Шынайы сыйлық қосыңыз, бала соған монета жинайды.",
    install: "Экранға белгіше қою", installHint: "Bookser қосымша сияқты бір басқанда ашылады", installGo: "Қою", installIos: "Экранның төменгі жағындағы «Бөлісу» батырмасын, содан кейін «Басты экранға» дегенді басыңыз",
    help: "Қолдау", codeAgain: "Қайта кіріңіз, содан кейін жаңа код қоясыз",
  },
};

const en: Copy = {
  back: "Back", next: "Next", later: "Later", skip: "Skip", save: "Save", close: "Close", retry: "Try again",
  menu: "Menu", home: "Home", books: "Books", rewards: "Rewards", story: "Story", parents: "For parents",
  language: "Language", wait: "Opening…", offline: "No connection. Check the internet and try again.",
  coins: n => `${n} ${n === 1 ? "coin" : "coins"}`,
  start: "Start for free", browser: "Works right in the browser",
  signIn: {
    title: "Hello! Parents go first", hint: "Tap one button. No password needed.",
    guest: "Try without signing in",
    parents: "Please sign in first", parentsHint: "One tap and the parent area opens. Everything read so far is kept.",
  },
  save1: { title: "Shall we save your coins?", hint: "Call your mum or dad. They only need to tap one button." },
  owner: { title: "Whose coins are these?", hint: "Pick a child and the coins go to them.", other: "Another child", done: "Coins saved" },
  child: {
    title: "Who will be reading?", edit: "Name and age", name: "Child’s name", age: "How old?",
    fit: band => `We’ll pick stories for ${band}`, noName: "Type a name", taken: "This name is taken", step: (n, of) => `${n} of ${of}`,
  },
  code: {
    title: "A code just for you", hint: "Your child can’t open rewards and payments without it", fresh: "New code", freshHint: "Four digits only you know",
    forget: "If you forget it, just sign in again", saving: "Saving…",
  },
  hello: { title: name => `${name}, your turn!`, lead: "Who will read with you?", go: "Let’s go!" },
  phrase: {
    text: "I love reading!", say: "Read this aloud to me:", tap: "Tap and read", asking: "Allow the microphone", listening: "I’m listening",
    stuck: "I didn’t catch that. Tap the word", noMic: "The microphone is off. Read and tap the words", done: "Great! I can hear you",
    rule: "Coins for every page", go: "Read a story",
  },
  tour: [
    ["This is your home", "A story is always waiting here. Now tap Books"],
    ["Here are all the stories", "Pick any you like. Now tap Rewards"],
    ["These are your rewards", "Swap coins for flames and heroes. Now back home!"],
  ],
  who: { title: "Who’s reading?" },
  fire: {
    fresh: "Hello! Here’s a new story", again: "Hello! Shall we read on?", all: "You’ve read every story! Once more?",
    page: (n, of) => `page ${n} of ${of}`, pages: n => `${n} ${n === 1 ? "page" : "pages"}`,
    read: "Read", more: "Read on", choose: "Choose a story", today: "Today", minutes: (n, of) => `${n} of ${of} min`, streak: "In a row",
    days: n => `${n} ${n === 1 ? "day" : "days"}`, talk: "Talk", fireOn: "Turn the fire sound on", fireOff: "Turn the fire sound off", success: "My progress",
    who: "Switch reader",
  },
  shelf: {
    title: "What shall we read?", search: "Find a story", clear: "Clear", none: "No such story yet", noneHint: "Try another word",
    tales: "Stories", science: "Science", mine: "Mine", forYou: "For you", harder: "A bit harder", easier: "A bit easier", started: "Keep reading", family: "My books",
    read: "Read", go: "Read on", again: "Again", done: "Finished", pages: n => `${n} pages`,
    ownTitle: "Got a favourite book at home?", ownHint: "Take photos of its pages or upload a PDF, and we’ll read it together", photo: "Take photos", pdf: "Upload a PDF", more: "Add another book", photoShort: "Photos", manage: "Edit or delete", help: "Help me choose",
    soon: "Stories will appear here soon",
  },
  prizes: {
    title: "Rewards", left: "Need", ready: "Ready to unlock!", skins: "Bookser", heroes: "Heroes", family: "From parents",
    on: "Wearing", wear: "Wear", withMe: "With me", pick: "Choose", ask: "Ask", waiting: "Waiting", sure: "Sure?", gifts: "Gifts for Bookser", giftsHint: "Unlocked by levels",
    fresh: "New gift!", bought: "Bookser has a new flame!", hero: name => `${name} is with you now!`, asked: "We’ve asked your parents", few: "Not enough coins yet", fewHint: "Read one more story",
    noFamily: "Your parents haven’t added rewards yet", noFamilyHint: "Ask them to open the parent area", animals: "Friends", more: "More", arena: "Reading arena", rating: "Ranking", cards: "Cards", success: "My progress",
    needParent: "Ask a parent to sign in first",
  },
  page: { listen: "Listen", stop: "Stop" },
  finish: {
    title: "Story finished!", whole: "For the whole story", part: "For this reading", again: "Read once more!", next: "Next", retell: "Tell Bookser the story", noNew: "You already have the coins for this story. A new one brings more!",
    cap: "That’s enough coins for today. More tomorrow!", saved: "In your wallet", total: "Coins in all", left: page => `Your place is saved: page ${page}`,
  },
  parent: {
    title: "For parents", add: "Add a child", week: "This week", asks: "Waiting for your answer", report: "Reading report", hard: "Tricky words", hardNone: "They appear after the first story",
    prizes: "Rewards and prices", history: "Reading history", account: "Account and code", edit: "Name and age", newCode: "Change the code", arena: "Online games in the arena", arenaHint: "An opponent only sees the scores", out: "Sign out", sureOut: "Really sign out?", settings: "Language, sound and theme", plan: "Subscription",
    codeSaved: "New code saved", saved: "Saved", coins: "How coins are earned", signIn: "Sign in",
    signInHint: "So reading and coins stay safe if the phone changes.",
    minutes: n => n === 1 ? "minute" : "minutes", words: n => n === 1 ? "word" : "words", tales: n => n === 1 ? "story" : "stories",
    quiet: "No reading this week yet", allow: "Allow", notNow: "Not now", allowed: "Reward allowed", declined: "Answered: not now",
    kid: name => `${name}: name and age`, less: "Cheaper", more: "Dearer", ready: "Add with one tap", own: "Your own reward", ownName: "What will you give?", ownPrice: "Price in coins",
    photo: "Photo of the reward", icon: "Icon", addIt: "Add", remove: "Remove", noPrizes: "Add a real reward and your child will save coins for it.",
    install: "Icon on your screen", installHint: "Bookser opens with one tap, like an app", installGo: "Add", installIos: "Tap Share at the bottom of the screen, then Add to Home Screen",
    help: "Support", codeAgain: "Sign in again and you’ll set a new code",
  },
};

export const PATH_COPY: Record<Language, Copy> = { ru, kk, en };
export type PathCopy = Copy;
