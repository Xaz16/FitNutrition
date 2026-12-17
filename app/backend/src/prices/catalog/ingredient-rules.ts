export interface IngredientRule {
  categories: string[];
  include: RegExp;
  exclude?: RegExp;
  gramsPerMl?: number;
}

const MILK_DENSITY = 1.03;

export const INGREDIENT_RULES: Record<string, IngredientRule> = {
  'Овсяные хлопья': {
    categories: ['ovsyanye_hlopya'],
    include: /хлопья|геркулес/i,
    exclude: /каша|отруб|ассорти|смесь|злак|быстров|клубник|малин|яблок|изюм|ягод|фрукт/i,
  },
  'Молоко 2,5%': {
    categories: ['moloko-slivki-molochnye-kokteyli-i-sguschennoe-moloko'],
    include: /^молоко.*2,5 ?%/i,
    exclude: /топл[её]н|безлактоз|сгущ|шоколад|какао|коктейл|сух/i,
    gramsPerMl: MILK_DENSITY,
  },
  Банан: { categories: ['frukty-yagody'], include: /^банан/i },
  'Яйцо куриное': { categories: ['yayco'], include: /^яйцо куриное/i },
  'Творог 5%': {
    categories: ['tvorog-tvorozhnye-massy'],
    include: /^творог.*(^|\s)5 ?%/i,
    exclude: /(^|\s)с (?!м\.)|зерн[её]н|безлактоз|ванил|(^|\s)змж/i,
  },
  'Сметана 15%': { categories: ['kislomolochnye-produkty-kefir-smetana'], include: /^сметана.*15 ?%/i, exclude: /безлактоз/i },
  'Мука пшеничная': {
    categories: ['muka-smesi-ingredienty-dlya-vypechki'],
    include: /^мука.*пшеничн/i,
    exclude: /цельнозерн|блинн|смесь|ржан/i,
  },
  Сахар: {
    categories: ['sahar_i_saharozameniteli'],
    include: /^сахар/i,
    exclude: /заменител|ванил|пудра|тростник|кусков|рафинад|колот|порцион|стик|кокос|желир|, \d г$/i,
  },
  'Масло сливочное': {
    categories: ['maslo-slivochnoe-margarin-mayonez'],
    include: /^масло (сладко)?сливочн/i,
    exclude: /топл[её]н|безлактоз|шоколад|бутербродн|с (чесн|зелен|трюф|сол)/i,
  },
  'Сыр твёрдый': {
    categories: ['tverdye_i_polutverdye'],
    include: /^сыр тв[её]рдый/i,
    exclude: /тарелка|x-tra|с (лисич|трюф|пажит|орех)/i,
  },
  'Хлеб цельнозерновой': { categories: ['hlebnye_izdeliya_1', 'hleb-1'], include: /^хлеб(?!ц).*цельнозерн/i },
  'Йогурт натуральный': {
    categories: ['yogurty-i-tvorozhennye-deserty'],
    include: /^йогурт.*(натуральн|классическ|греческ)/i,
    exclude: /(^|\s)(со?|со вкусом) (?!м\.|пробиот)|вкус|безлактоз|кокос/i,
    gramsPerMl: MILK_DENSITY,
  },
  Мёд: { categories: ['med_1'], include: /^м[её]д /i, exclude: /суфле|(^|\s)с (орех|ягод|имбир)|сот/i, gramsPerMl: 1.4 },
  Гречка: {
    categories: ['grechka'],
    include: /гречнев|гречка/i,
    exclude: /хлопья|зел[её]н|с гриб|с овощ|с мяс/i,
  },
  Рис: {
    categories: ['ris_5'],
    include: /^(крупа )?рис/i,
    exclude: /дик|красн(ый|ого)|ч[её]рн|бур|ассорти|смесь|суши|ризотто|с овощ/i,
  },
  'Макароны твёрдых сортов': {
    categories: ['makaronnye_izdeliya'],
    include: /^макаронные изделия.*(тв[её]рд|barilla|pasteroni|makfa|шебекинск|de cecco|federici)/i,
    exclude: /лазан|lasagne|гнезда|детск|фигурн|рисов|гречнев|безглютен|без глютен|соус/i,
  },
  'Куриное филе': {
    categories: ['kurica'],
    include: /филе (грудки|куриное|цыпл)/i,
    exclude: /бедр|голен|индейк|маринад|копч|шашлык/i,
  },
  Говядина: {
    categories: ['govyadina_telyatina_1'],
    include: /говя|азу|гуляш/i,
    exclude: /реб[её]р|р[её]брышк|голяшк|на кости|суповой|набор|стейк|бекон|печень|язык|фарш|котлет|телят/i,
  },
  'Фарш свиной': { categories: ['farsh'], include: /^фарш.*свинин|^фарш свиной/i, exclude: /говя|кур|индейк/i },
  Минтай: {
    categories: ['rybnaya_gastronomiya', 'zamorozhennye-ryba-i-moreprodukty', 'ryba', 'zamorozhennaya_ryba_1'],
    include: /^минтай/i,
    exclude: /вялен|солом|фарш|икра|суш|печень|панир|кляр/i,
  },
  Лосось: {
    categories: ['rybnaya_gastronomiya', 'zamorozhennye-ryba-i-moreprodukty', 'ryba', 'zamorozhennaya_ryba_1'],
    include: /^(лосось|с[её]мга)/i,
    exclude: /сол[её]н|копч|суповой|набор|вялен|хребт|брюшк|голов|котлет|паштет|фарш/i,
  },
  'Филе индейки': { categories: ['indeyka'], include: /филе/i, exclude: /маринад|копч|шашлык|фарш/i },
  Креветки: {
    categories: ['krevetki_5'],
    include: /^креветк/i,
    exclude: /панир|кляр|темпур|соус|рассол|заливк/i,
  },
  Картофель: { categories: ['kartofel'], include: /картофель/i, exclude: /сладк|батат|фри|дольк/i },
  Морковь: { categories: ['svekla_morkov'], include: /морковь/i, exclude: /корейск|очищ/i },
  'Лук репчатый': { categories: ['luk-chesnok'], include: /лук репчатый/i, exclude: /красн|очищ|бел/i },
  'Капуста белокочанная': { categories: ['kapusta'], include: /капуста белокочанная/i, exclude: /шинков|квашен/i },
  Свёкла: { categories: ['svekla_morkov'], include: /св[её]кла/i, exclude: /вар[её]н|очищ/i },
  Помидоры: { categories: ['ogurcy_tomaty'], include: /^(томат|помидор)/i, exclude: /черри|вялен/i },
  Огурцы: { categories: ['ogurcy', 'ogurcy_tomaty'], include: /^огур/i, exclude: /\d\s*шт|сол[её]н|марин/i },
  'Перец болгарский': { categories: ['perec'], include: /^перец/i, exclude: /чили|остр|тайск/i },
  Кабачок: { categories: ['kabachki'], include: /кабач|цукини/i },
  'Брокколи замороженная': {
    categories: ['zamorozhennye-ovoschi-i-smesi'],
    include: /капуста брокколи/i,
    exclude: /смесь|котлет/i,
  },
  Чеснок: { categories: ['luk-chesnok'], include: /^чеснок/i },
  Зелень: { categories: ['zelen_pryanye_travy'], include: /^(укроп|петрушка|ассорти зелени|лук зел[её]ный)/i },
  'Сельдерей стеблевой': {
    categories: ['zelen-salaty-griby', 'ovoschi', 'salaty_2'],
    include: /сельдерей.*стеб|стеб.*сельдере/i,
  },
  Яблоко: { categories: ['yabloki_grushi'], include: /яблок/i },
  Апельсин: { categories: ['citrusovye'], include: /^апельсин/i },
  Изюм: { categories: ['suhofrukty', 'semechki'], include: /^изюм/i, exclude: /шоколад|глазур/i },
  'Масло подсолнечное': {
    categories: ['rastitelnoe-maslo'],
    include: /^масло подсолнечное/i,
    exclude: /добавлен|нерафинир|смесь|спрей|с маслом/i,
  },
  'Масло оливковое': {
    categories: ['olivkovye_masla'],
    include: /^масло оливковое/i,
    exclude: /подсолн|базилик|трюф|чесн|лимон|перц|спрей|pomace/i,
  },
  'Томатная паста': { categories: ['tomatnaya_pasta_2'], include: /томатн/i, exclude: /соус|кетчуп/i },
  'Фасоль консервированная': {
    categories: ['ovoshchnye_konservy'],
    include: /^фасоль (красная|белая)/i,
    exclude: /соусе|стручк|пикант|с (овощ|гриб|мяс)/i,
    gramsPerMl: 1,
  },
  Нут: { categories: ['nut'], include: /^нут/i },
  Киноа: { categories: ['kinoa', 'krupy_1'], include: /^(крупа )?киноа/i, exclude: /смесь|хлопья|с /i },
  'Кефир 1%': {
    categories: ['kefir'],
    include: /^кефир.*(^|\s)1 ?%/i,
    exclude: /безлактоз/i,
    gramsPerMl: MILK_DENSITY,
  },
  'Арахисовая паста': {
    categories: ['desertnye_pasty'],
    include: /арахис/i,
    exclude: /шоколад|какао|кокос|банан|карамел|нуга|джем/i,
  },
  'Грецкие орехи': { categories: ['orehi', 'semechki'], include: /^грецк/i, exclude: /в скорлупе|м[её]д/i },
  'Соевый соус': {
    categories: ['soevyy_sous'],
    include: /^соус соевый/i,
    exclude: /терияки|гриб|имбир|чесн|кунжут/i,
  },
  Горчица: { categories: ['gorchica_4'], include: /^горчица/i, exclude: /порош|семена|м[её]д/i },
  Кунжут: { categories: ['specii-i-pripravy', 'konditerskiy_dekor'], include: /^(семена )?кунжут/i, exclude: /ч[её]рн/i },
  Тофу: { categories: ['rastitelnye_tofu'], include: /тофу/i, exclude: /копч[её]н|гриб|паприк|трав|укроп/i },
  Моцарелла: { categories: ['rassolnye', 'myagkie_i_tvorozhnye'], include: /моцарелл/i, exclude: /копч|палочк|безлактоз/i },
  Лаваш: { categories: ['lavash_lepeshki_pita'], include: /^лаваш/i, exclude: /сыр|чесн/i },
};
