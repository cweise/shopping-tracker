/** Eine abgerufene Mail, egal ob aus Gmail oder IMAP. */
export interface RawMail {
  /** eindeutig je Konto (Gmail-ID bzw. Ordner:UID) */
  id: string;
  accountId: string;
  from: string; // Adresse
  fromName: string; // Anzeigename
  subject: string;
  date: number; // ms
  text: string; // Klartext (aus HTML umgewandelt, falls nötig)
  link: string | null; // Link zur Mail im Webmailer, falls bekannt
}

/** Nur Kopfdaten – reicht für den Vorfilter, bevor wir den ganzen Inhalt laden. */
export interface MailHeader {
  from: string;
  fromName: string;
  subject: string;
}
