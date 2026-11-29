// Local TF-IDF embedder — the keyless fallback when no Qwen API key is set.
// Produces sparse vectors ({ dimensionIndex: tf-idf weight }) over a vocabulary
// fitted on the indexed documents. Pure TypeScript, no network, no key needed.

export interface TfidfModel {
  vocab: { [token: string]: number };
  idf: { [token: string]: number };
}

const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'but', 'of', 'to', 'in', 'on', 'for', 'with',
  'is', 'are', 'was', 'were', 'be', 'been', 'it', 'its', 'this', 'that', 'as',
  'at', 'by', 'from', 'will', 'shall', 'can', 'may', 'you', 'your', 'we', 'our',
  'they', 'their', 'he', 'she', 'his', 'her', 'i', 'me', 'my', 'if', 'then',
  'than', 'so', 'such', 'not', 'no', 'yes', 'do', 'does', 'did', 'have', 'has',
  'had', 'what', 'when', 'where', 'which', 'who', 'whom', 'how', 'why', 'all',
  'any', 'each', 'per', 'up', 'out', 'over', 'under', 'into', 'about', 'after',
  'before', 'between', 'during', 'through', 'etc', 'also', 'only', 'very',
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

export class TfidfEmbedder {
  private vocab: { [token: string]: number } = {};
  private idf: { [token: string]: number } = {};
  private fitted = false;

  /** Build the vocabulary + IDF weights from the corpus of document texts. */
  fit(documents: string[]): void {
    const docCount = documents.length;
    const df: { [token: string]: number } = {};
    const vocab: { [token: string]: number } = {};
    for (const doc of documents) {
      const seen = new Set(tokenize(doc));
      for (const token of seen) {
        df[token] = (df[token] || 0) + 1;
        if (!(token in vocab)) vocab[token] = Object.keys(vocab).length;
      }
    }
    const idf: { [token: string]: number } = {};
    for (const token of Object.keys(df)) {
      idf[token] = Math.log((docCount + 1) / (df[token] + 1)) + 1;
    }
    this.vocab = vocab;
    this.idf = idf;
    this.fitted = true;
  }

  embed(text: string): { [index: number]: number } {
    if (!this.fitted) this.fit([text]);
    const counts: { [token: string]: number } = {};
    for (const token of tokenize(text)) counts[token] = (counts[token] || 0) + 1;
    const vec: { [index: number]: number } = {};
    for (const token of Object.keys(counts)) {
      const idx = this.vocab[token];
      if (idx === undefined) continue;
      vec[idx] = counts[token] * (this.idf[token] || 1);
    }
    return vec;
  }

  embedBatch(texts: string[]): { [index: number]: number }[] {
    return texts.map((t) => this.embed(t));
  }

  get dims(): number {
    return Object.keys(this.vocab).length;
  }

  toJSON(): TfidfModel {
    return { vocab: this.vocab, idf: this.idf };
  }

  static fromJSON(model: TfidfModel): TfidfEmbedder {
    const e = new TfidfEmbedder();
    e.vocab = model.vocab;
    e.idf = model.idf;
    e.fitted = true;
    return e;
  }
}
