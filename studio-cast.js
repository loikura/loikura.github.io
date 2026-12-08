const jump = 'https://sp.shonenjump.com/j/rensai/gintama/';

// Each entry pairs the Shonen Jump portrait number with a preferred genre and its lines.
const groups = [
  ['万事屋', [
    ['sadaharu', '定春', 4, '日常', '汪！汪！汪！']
  ]],
  ['真选组', [
    ['kondo', '近藤勋', 5, '恋爱', '队员都到了，怎么片单一个名字都没到？', '全员点名！{total} 部到齐，{genre}最有气势。阿妙小姐，你看我点得响不响？', '已追完 {finished} 部，还有 {planned} 部候命。全员原地休整，我先去找阿妙小姐。'],
    ['hijikata', '土方十四郎', 6, '战斗', '空表一张。填完再交，蛋黄酱暂扣。', '《追番局中法度》第一条，{total} 部归档，{genre}另列。第二条，看片时允许加蛋黄酱。', '看了 {episodes} 集，搁置 {paused} 部。没看完的别勾销，蛋黄酱的账也不例外。'],
    ['okita', '冲田总悟', 7, '战斗', '还没填？土方先生，正好替你认领这张欠条。', '{total} 部里{genre}。副长，帮忙站在屏幕旁验收一下，记得别挡字幕。', '追了 {episodes} 集，留了 {paused} 部搁置。副长的名字我也顺手挪进那栏了。']
  ]],
  ['攘夷派', [
    ['katsura', '桂小太郎', 9, '校园', '片单没有人员名册。伊丽莎白，重新清点！', '是桂负责的入队登记。已有 {total} 部入册，{genre}，请交由伊丽莎白存档。', '已看 {episodes} 集，仍有 {planned} 部等待接头。地点改到荞麦面摊，务必保密。'],
    ['elizabeth', '伊丽莎白', 10, '搞笑', '【举牌】片单空白。', '【举牌】登记 {total} 部，{genre}。牌子背面留给观后感。', '【翻牌】看了 {episodes} 集。还有 {paused} 部搁置。请把我的牌还回来。']
  ]],
  ['鬼兵队', [
    ['takasugi', '高杉晋助', 11, '战斗', '白纸么。就看看你愿意把什么留在上面。', '{total} 部，{genre}。这份片单里，有多少能让人看完还睡不着？', '看了 {episodes} 集，收尾 {finished} 部。值得回头的结局，一部就够。']
  ]]
];

const originals = [
  { id: 'gintoki', name: '银时', image: '/media/studio-gintoki.png', font: 'Long Cang', group: '万事屋', genre: '日常' },
  { id: 'shinpachi', name: '新八', image: '/media/studio-shinpachi.png', font: 'Ma Shan Zheng', group: '万事屋', genre: '校园' },
  { id: 'kagura', name: '神乐', image: '/media/studio-kagura.png?v=portrait', font: 'Zhi Mang Xing', group: '万事屋', genre: '搞笑' }
];

export const watchCast = Object.fromEntries([
  ...originals,
  ...groups.flatMap(([group, characters]) => characters.map(([id, name, portrait, genre, empty, ...lines]) => ({
    id, name, group, genre, empty, lines,
    fixed: lines.length === 0,
    image: '/media/studio-cast/jump-' + portrait + '.webp',
    font: 'Studio Hand ' + id,
    fontUrl: '/fonts/studio-cast/' + id + '.ttf'
  })))
].map(character => [character.id, { ...character, source: jump, credit: '少年 Jump' }]));

export const watchSpeakerGroups = Object.entries(Object.groupBy(Object.values(watchCast), actor => actor.group))
  .map(([group, characters]) => [group, characters.map(({ id, name }) => [id, name])]);
