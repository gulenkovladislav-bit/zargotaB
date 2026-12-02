'use strict';

const quillThought = {
  text:'Ну здравствуй, мой любимый друг. Скажешь мне сегодня, кто пиздит, а кто нет? Один вопрос в день, помню.',
  textUk:'Ну привіт, мій любий друже. Скажеш мені сьогодні, хто пиздить, а хто ні? Одне питання на день, пам’ятаю.'
};

function revise(episode) {
  const quill = episode.nodes.find(n => n.id === 'linin-desk-inspect-quill');
  const note = episode.nodes.find(n => n.id === 'linin-desk-read-goblin-note');
  if (!quill?.objectInspection?.quill || !note?.objectInspection?.readableNote) {
    throw Error('Missing desk quill or readable letter');
  }
  Object.assign(quill, quillThought, {
    speaker:'lin-in', emotion:'smirk', showPortrait:true, firstShowPortrait:true
  });
  for (const bag of [episode.storyItems, episode.player?.inventoryItems]) {
    const item = bag?.find(i => i.itemId === 'linin-truth-quill');
    if (item) Object.assign(item, {
      description:'Моё перо пишет правду. Один вопрос в день.',
      descriptionUk:'Моє перо пише правду. Одне питання на день.',
      inspectSpeaker:'Лин’Ин', inspectSpeakerUk:'Лін’Ін',
      inspectText:quillThought.text, inspectTextUk:quillThought.textUk
    });
  }
  Object.assign(note.objectInspection.readableNote, {
    opening:'Крапива, есть одно очень важное дело. Жду тебя ',
    openingUk:'Кропиво, маю одну дуже важливу справу. Чекаю на тебе ',
    emphasis:'во дворе', emphasisUk:'на подвір’ї',
    closing:'.\nБоблин', closingUk:'.\nБоблін'
  });
  Object.assign(note, {
    text:'Сама просила его писать короче. Вот теперь сиди и гадай.',
    textUk:'Сама просила його писати коротше. От і сиди тепер гадай.'
  });

  // Both complete names are titles in the author's typography, including in oblique cases.
  const names = /(?<![\p{L}’'-])(?:импери(?:я|и|ю|ей|ею) (?:королевских домов каэн-торна|семи плам[её]н)|імпері(?:я|ї|ю|єю) (?:королівських домів каен-торна|семи полум[’'ʼ]їв))(?!\p{L})/giu;
  function titleCase(text) {
    return text.replace(names, match => match.toLowerCase().replace(/(^|[ -])(\p{L})/gu, (_, space, letter) => space+letter.toUpperCase()));
  }
  function normalizeNames(object) {
    for (const [key,value] of Object.entries(object)) {
      if (typeof value === 'string') {
        const normalized = titleCase(value);
        if (normalized !== value) object[key] = normalized;
      } else if (value && typeof value === 'object') normalizeNames(value);
    }
  }
  normalizeNames(episode);
  const yard = episode.nodes.find(n => n.id === 'linin-courtyard-at-the-hedge');
  const topic = yard?.slides?.find(p => p.text === 'Империя Каэн-Торна. Война Венцов.');
  if (topic) Object.assign(topic, {
    text:'Империя Королевских Домов Каэн-Торна. Война Венцов.',
    textUk:'Імперія Королівських Домів Каен-Торна. Війна Вінців.'
  });
  return episode;
}

module.exports={revise};
