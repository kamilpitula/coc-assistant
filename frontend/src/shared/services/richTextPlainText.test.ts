import { describe, expect, it } from 'vitest'

import { richTextPlainText } from '@/shared/services/richText'
import type { RichTextDocument } from '@/shared/types/RichText'

function paragraph(...children: unknown[]): unknown {
  return { type: 'paragraph', version: 1, children }
}

function text(content: string): unknown {
  return { type: 'text', version: 1, text: content }
}

function document(...blocks: unknown[]): RichTextDocument {
  return { root: { type: 'root', children: blocks } }
}

describe('richTextPlainText', () => {
  it('joins paragraphs with a newline and keeps a linebreak inside a paragraph', () => {
    const notes = document(paragraph(text('Hello')), paragraph(text('line one'), { type: 'linebreak', version: 1 }, text('line two')))

    expect(richTextPlainText(notes)).toBe('Hello\nline one\nline two')
  })

  it('lists nested list items on their own lines', () => {
    const notes = document({
      type: 'list',
      version: 1,
      children: [
        { type: 'listitem', version: 1, children: [text('first')] },
        { type: 'listitem', version: 1, children: [text('second'), { type: 'list', version: 1, children: [{ type: 'listitem', version: 1, children: [text('nested')] }] }] },
      ],
    })

    expect(richTextPlainText(notes)).toBe('first\nsecond\nnested')
  })

  it("keeps a link's text and drops its URL", () => {
    const notes = document(paragraph({ type: 'link', version: 1, url: 'https://example.com/cellar', children: [text('Read more')] }))

    expect(richTextPlainText(notes)).toBe('Read more')
  })

  it('is empty for an empty or missing document', () => {
    expect(richTextPlainText(document(paragraph()))).toBe('')
    expect(richTextPlainText(null)).toBe('')
  })
})
