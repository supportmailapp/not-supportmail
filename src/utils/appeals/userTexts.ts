// Everything `helper` itself says to an appellant, in the languages of `appeals`. Staff texts stay
// English and live in `texts.ts`. What `appeals` answers arrives translated already.

export type Locale =
  "en" | "de" | "fr" | "es" | "pt" | "ru" | "ja" | "zh" | "hi";

type UserTexts = {
  /** Popup title, at most 45 characters. */
  title: (id: number) => string;
  /** Popup field label, at most 45 characters. */
  label: string;
  /** Popup field description, at most 100 characters. */
  hint: string;
  /** Heading of the text that is given back after a failure. */
  yourMessage: string;
  unreachable: string;
  noAnswer: string;
  deadButton: string;
};

const TEXTS: Record<Locale, UserTexts> = {
  en: {
    title: (id) => `Appeal #${id}`,
    label: "Your message",
    hint: "The team reads it in your appeal.",
    yourMessage: "Your message:",
    unreachable: "Appeals cannot be reached from here right now.",
    noAnswer:
      "There was no usable answer. It may have arrived anyway, so please check the appeal before you try again.",
    deadButton: "This button no longer works.",
  },
  de: {
    title: (id) => `Einspruch #${id}`,
    label: "Deine Nachricht",
    hint: "Das Team liest sie in deinem Einspruch.",
    yourMessage: "Deine Nachricht:",
    unreachable: "Einsprüche sind von hier aus gerade nicht erreichbar.",
    noAnswer:
      "Es kam keine brauchbare Antwort. Vielleicht ist es trotzdem angekommen, also sieh bitte im Einspruch nach, bevor du es erneut versuchst.",
    deadButton: "Diese Schaltfläche funktioniert nicht mehr.",
  },
  fr: {
    title: (id) => `Recours n°${id}`,
    label: "Votre message",
    hint: "L'équipe le lira dans votre recours.",
    yourMessage: "Votre message :",
    unreachable: "Les recours sont inaccessibles d'ici pour le moment.",
    noAnswer:
      "Aucune réponse exploitable n'est arrivée. L'envoi a peut-être tout de même abouti, vérifiez donc le recours avant de réessayer.",
    deadButton: "Ce bouton ne fonctionne plus.",
  },
  es: {
    title: (id) => `Apelación n.º ${id}`,
    label: "Tu mensaje",
    hint: "El equipo lo leerá en tu apelación.",
    yourMessage: "Tu mensaje:",
    unreachable:
      "Ahora mismo no se puede acceder a las apelaciones desde aquí.",
    noAnswer:
      "No se ha recibido una respuesta válida. Puede que haya llegado igualmente, así que revisa la apelación antes de volver a intentarlo.",
    deadButton: "Este botón ya no funciona.",
  },
  pt: {
    title: (id) => `Apelação nº ${id}`,
    label: "Sua mensagem",
    hint: "A equipe vai ler na sua apelação.",
    yourMessage: "Sua mensagem:",
    unreachable: "Não é possível acessar as apelações por aqui no momento.",
    noAnswer:
      "Não houve uma resposta utilizável. Pode ter chegado mesmo assim, então confira a apelação antes de tentar novamente.",
    deadButton: "Este botão não funciona mais.",
  },
  ru: {
    title: (id) => `Апелляция №${id}`,
    label: "Ваше сообщение",
    hint: "Команда прочитает его в вашей апелляции.",
    yourMessage: "Ваше сообщение:",
    unreachable: "Сейчас отсюда не удаётся связаться с сервисом апелляций.",
    noAnswer:
      "Нормального ответа не получено. Возможно, всё всё равно дошло, поэтому проверьте апелляцию, прежде чем пробовать снова.",
    deadButton: "Эта кнопка больше не работает.",
  },
  ja: {
    title: (id) => `異議申し立て #${id}`,
    label: "メッセージ",
    hint: "チームが異議申し立て内で確認します。",
    yourMessage: "あなたのメッセージ:",
    unreachable: "現在、ここから異議申し立てに接続できません。",
    noAnswer:
      "有効な応答がありませんでした。届いている可能性もあるため、再試行する前に異議申し立てを確認してください。",
    deadButton: "このボタンは使えなくなりました。",
  },
  zh: {
    title: (id) => `申诉 #${id}`,
    label: "你的消息",
    hint: "团队会在你的申诉中查看。",
    yourMessage: "你的消息：",
    unreachable: "目前无法从这里连接到申诉服务。",
    noAnswer: "没有收到有效的回应。内容仍可能已送达，请先查看申诉，再重试。",
    deadButton: "此按钮已失效。",
  },
  hi: {
    title: (id) => `अपील #${id}`,
    label: "आपका मैसेज",
    hint: "टीम इसे आपकी अपील में पढ़ेगी।",
    yourMessage: "आपका मैसेज:",
    unreachable: "अभी यहाँ से अपील तक नहीं पहुँचा जा सकता।",
    noAnswer:
      "कोई काम का जवाब नहीं मिला। हो सकता है कि यह फिर भी पहुँच गया हो, इसलिए दोबारा कोशिश करने से पहले अपील देख लें।",
    deadButton: "यह बटन अब काम नहीं करता।",
  },
};

/** The language for a Discord locale such as `es-419`. Unknown ones get English. */
export function userLocale(discordLocale: string): Locale {
  const language = discordLocale.split("-")[0]!;
  return Object.hasOwn(TEXTS, language) ? (language as Locale) : "en";
}

export const userTexts = (locale: Locale): UserTexts => TEXTS[locale];
