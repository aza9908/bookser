import type { Language } from "@/lib/types";

/** Each pair is a story detail and a related action. Entries are stems, or
 * complete words prefixed by "=" to avoid short accidental matches. */
type Beat = readonly [detail: string, action: string];
export type Passage = {
  title: string;
  text: string;
  beats: readonly [Beat, Beat, Beat];
};
export type RoundScore = { accuracy: number; wpm: number; retell: number };

// Both readers get exactly the same short story. Keep indices stable for invitations.
/** Stories every installed version knows: a game by code may meet an older app. */
export const sharedStories = 3;
export const passages: Record<Language, Passage[]> = {
  ru: [
    {
      title: "Маленький гость",
      text: "После дождя Мира нашла в саду мокрого котёнка. Она завернула малыша в свой шарф и отнесла домой. В тепле котёнок громко замурлыкал.",
      beats: [
        ["котен котят кошеч котик =кота =кот кошк малыш пушист", "нашл наход замет увидел встрет промок замерз дрожа"],
        ["шарф плато платк плед малыш котен котят кошк =кота дом тепло", "завер закут укут накры укры согрева принес отнес унес понес забра взял отвод"],
        ["котен котят кошк =кот котик малыш громк тепло тепл дом", "замур мурлык мурча заурч урча согрел отогрел высох"],
      ],
    },
    {
      title: "Солнечный сюрприз",
      text: "Весной дедушка подарил Ане семечко. Аня посадила его у окна и каждый день поливала. Летом у окна расцвёл высокий подсолнух с жёлтыми лепестками.",
      beats: [
        ["семеч семен зерн", "подар =дал отдал получ взял принес"],
        ["семеч семен зерн росток ростк цветок цвето =аня =она окн горш день вод", "посад сажа посея выраст полив ухаж"],
        ["подсолн цветок цветочек лепестк", "вырос расцвел зацвел появи раскрыл получ"],
      ],
    },
    {
      title: "Мост через ручей",
      text: "Муравей не мог перебраться через широкий ручей. Мальчик положил длинную ветку поперёк ручья. Муравей прошёл по ветке и добрался до своего дома.",
      beats: [
        ["мурав", "застря останов боял испуга не_мог не_умел не_смог неуда застре трудн"],
        ["ветк веточ палк палоч мост дощеч бревн", "полож перекин постав построи сделал протян помог нашел бросил подлож"],
        ["мурав дом берег сторон руче ручь муравейник мост", "добр дост преодол прошел переш верну перебрал попал прополз переполз дошел прибеж"],
      ],
    },
    {
      title: "Мяч под лодкой",
      text: "Саша пинал мяч, и тот укатился под старую лодку. Щенок залез под лодку и вытолкнул мяч носом. Саша угостил щенка вкусным печеньем.",
      beats: [
        ["мяч лодк", "укатил закатил покатил улетел потеря пропал застрял"],
        ["щен собак =пес =пса мяч лодк =носом", "залез вытолк толк вытащ достал принес помог выкат подполз"],
        ["щен собак =пес =пса =псу печень вкусн", "угост накорм =дал отдал подар поделил похвал поблагодар"],
      ],
    },
    {
      title: "Огонёк в метели",
      text: "Вечером началась сильная метель, и бабушка не видела дорогу. Тимур зажёг яркий фонарик и вышел навстречу. Вместе они дошли до калитки и согрелись чаем.",
      beats: [
        ["метел снег буран вьюг бабушк бабул дорог", "не_виде не_наш не_могл потеря заблуд начал подня замел сбил"],
        ["фонар свет ламп тимур мальчик внук", "зажег включ вышел светил посвет пошел взял побеж встрет"],
        ["чай чаем чаю калитк вместе бабушк бабул", "дошли вернул согрел пришли выпил пили попил"],
      ],
    },
    {
      title: "Домик для скворцов",
      text: "Папа и Дина сделали из досок скворечник. Они повесили его на высокую берёзу возле школы. Весной там поселились скворцы и запели звонкую песню.",
      beats: [
        ["скворечн домик доск досок папа", "сделал делал построи смастер мастери сколот"],
        ["дерев берез скворечн домик школ", "повес повеш подвес прикреп прибил установ"],
        ["скворц птиц птенц песн", "посел запел пели прилет поют спел щебет =жили"],
      ],
    },
  ],
  kk: [
    {
      title: "Кішкентай қонақ",
      text: "Жаңбырдан кейін Мира бақшадан үсті су болған марғауды тауып алды. Ол марғауды жылы орамалына орап, үйіне алып келді. Жылы үйде марғау бірден пырылдай бастады.",
      beats: [
        ["марға мысық мысығ", "тап тауып көріп көрді кездест тоң сула байқ малшын"],
        ["орамал шарф шәлі көрпе марға мысық мысығ үйі үйге", "орап орад ораға орай жап жауып әкел алып апар әкет"],
        ["марға мысық мысығ үйі үйде жылы", "пырыл мияула жылын кепті"],
      ],
    },
    {
      title: "Күннің сыйы",
      text: "Көктемде атасы Айшаға бір дән сыйлады. Айша дәнді терезе алдына екті. Ол күн сайын су құйды. Жазда терезе алдында сары күнбағыс гүлдеді.",
      beats: [
        ["дән тұқым шекілдеуік", "сыйла берд беріп берген =алды әкел"],
        ["айша дән тұқым шекілдеуік гүл терез =су =ол өсімдік", "=екті еккен егіп отырғыз септ сепкен құй суар бапта өсір"],
        ["күнбағыс гүл", "гүлде өсіп өсті өскен шық шыққ жайна ашыл пайда"],
      ],
    },
    {
      title: "Бұлақтағы көпір",
      text: "Кішкентай құмырсқа кең бұлақтан өте алмады. Бір бала судың үстіне ұзын бұтақ қойды. Құмырсқа бұтақтың бойымен жүгіріп өтіп, өз үйіне аман жетті.",
      beats: [
        ["құмырсқа", "=алмады алмай алмаған қинал тоқта қорық тұрып"],
        ["бұтақ таяқ көпір ағаш шыбық тақтай", "қой сал төс таста жасад жасап берд көмектес тап әкел"],
        ["құмырсқа үйі жаға бетіне бұтақ көпір", "жетт жетіп жеткен =өтті өтіп өткен барды барғ орал қайт жүгір"],
      ],
    },
    {
      title: "Қайық астындағы доп",
      text: "Санжар доп тепті, доп ескі қайықтың астына домалап кетті. Күшік қайықтың астына кіріп, допты тұмсығымен итеріп шығарды. Санжар күшікке дәмді печенье берді.",
      beats: [
        ["доп қайық", "домала жоғал түсті түсіп"],
        ["күшік =ит =иті доп қайық тұмсы", "итер шығар алып әкел көмек кіріп"],
        ["күшік =итке =итті печенье тамақ дәмді", "берді беріп тамақтанд сыйла жегіз мақта алғыс"],
      ],
    },
    {
      title: "Боранда жанған шам",
      text: "Кешке қатты боран басталып, әже жолды көрмей қалды. Тимур жарық фонарын жағып, алдынан шықты. Екеуі бірге қақпаға жетіп, ыстық шай ішіп жылынды.",
      beats: [
        ["боран әже жол қар", "бастал адас тоқта соқты соғып жоғалт"],
        ["фонар =шам шамды шамын жарық тимур бала немере", "жақты жағып жаққан шықты шығып қосты әкел апар"],
        ["шай қақпа бірге екеуі", "жетт жетіп ішіп ішті жылын келді оралд"],
      ],
    },
    {
      title: "Қараторғайдың үйі",
      text: "Әкесі мен Дина қараторғайға арнап кішкентай ұя жасады. Олар ұяны мектеп жанындағы биік қайыңға ілді. Көктемде құстар сол ұяға қоныстанып, әдемі ән салды.",
      beats: [
        ["ұя әке", "жасад жасап құрас соқты соғып"],
        ["қайың ағаш мектеп ұя", "ілді іліп байла орнат қойды"],
        ["торғай қараторғай құс", "қоныс сайра ұшып келді салды"],
      ],
    },
  ],
  en: [
    {
      title: "A tiny guest",
      text: "After the rain Mira found a wet kitten in the garden. She wrapped it in her scarf and carried it home. The warm kitten purred loudly.",
      beats: [
        ["kitten kitty =cat", "found find saw noticed spotted met shiver soak froze"],
        ["scarf shawl blanket kitten kitty =cat home", "wrap cover snugg tuck =put carried carry took take brought bring rescue help"],
        ["kitten kitty =cat warm home =it loud", "purr warmed dried"],
      ],
    },
    {
      title: "A sunny surprise",
      text: "In spring Grandpa gave Anna a seed. She planted it by the window and watered it every day. In summer a tall yellow sunflower bloomed there.",
      beats: [
        ["seed", "gave give got brought received gifted"],
        ["seed plant =she anna flower window =it day", "plant water cared sow"],
        ["sunflower =flower =flowers", "grew grow bloom flowered appear opened sprout"],
      ],
    },
    {
      title: "A bridge for one",
      text: "A little ant could not cross a wide stream. A boy laid a long stick across the water. The ant walked along the stick and reached home.",
      beats: [
        ["=ant =ants", "couldn cannot stuck afraid trapped scared unable trouble stranded needed =not"],
        ["stick twig bridge branch log plank", "laid lay put placed built made gave helped found set dropped used"],
        ["=ant =ants home bank side =it stream bridge", "reach crossed went walked crawl return run ran passed"],
      ],
    },
    {
      title: "A ball under the boat",
      text: "Sam kicked his ball and it rolled under an old boat. A puppy crept under the boat and pushed the ball out. Sam gave the puppy a tasty biscuit.",
      beats: [
        ["ball boat", "roll lost kick stuck disappear"],
        ["puppy dog ball boat", "crept crawl push pull fetch help brought bring"],
        ["puppy dog biscuit treat cookie snack", "gave give fed feed share thank"],
      ],
    },
    {
      title: "A light in the snow",
      text: "A snowstorm began and Grandma could not see the road. Tim lit a bright lamp and went to meet her. Together they reached the gate and drank tea.",
      beats: [
        ["snow storm blizzard grandma granny road", "began start lost couldn =not hid"],
        ["lamp light lantern torch =tim boy", "=lit turned went took ran met shone"],
        ["gate =tea together", "reach drank drink came got warm return"],
      ],
    },
    {
      title: "A home for starlings",
      text: "Dad and Dina built a small birdhouse. They hung it on a tall birch tree by the school. In spring the starlings moved in and sang a cheerful song.",
      beats: [
        ["birdhouse house box dad", "built build made make"],
        ["tree birch birdhouse house school", "hung hang put fixed nailed tied"],
        ["bird starling song", "moved sang sing came live flew nest"],
      ],
    },
  ],
};
