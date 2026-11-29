import { DecoratorNode, type LexicalNode, type NodeKey, type SerializedLexicalNode, type Spread } from 'lexical'
import type { ReactElement } from 'react'

import { MentionChip } from '@/shared/components/mention-chip/mention-chip'

/** The Campaign material a Mention can point at (specs/mentions/spec.md, Mention node). */
export type MentionTargetType = 'Investigator' | 'HumanNpc' | 'MythosCreature' | 'Item' | 'Handout'

/** The owner a Handout Mention names; any other Mention carries no owner. */
export type MentionOwnerType = 'Scene' | 'Item'

/** What creating a Mention needs: its target with the name shown at insertion, and the owner for a Handout. */
export interface MentionPayload {
  targetType: MentionTargetType
  targetId: string
  lastKnownName: string
  ownerType?: MentionOwnerType
  ownerId?: string
}

export type SerializedMentionNode = Spread<
  {
    targetType: MentionTargetType
    targetId: string
    lastKnownName: string
    ownerType: MentionOwnerType | null
    ownerId: string | null
  },
  SerializedLexicalNode
>

/**
 * An atomic inline Mention of Campaign material in Scene Keeper notes (specs/mentions/spec.md, Mention node).
 * The node stores the target's id with its last known name; the shown name resolves on read. The chip rendering in
 * decorate() is provisional: PBI-MEN-001 phase 3 replaces it with the mention chip and its resolved names.
 */
export class MentionNode extends DecoratorNode<ReactElement> {
  __targetType: MentionTargetType
  __targetId: string
  __lastKnownName: string
  __ownerType: MentionOwnerType | null
  __ownerId: string | null

  constructor(targetType: MentionTargetType, targetId: string, lastKnownName: string, ownerType: MentionOwnerType | null = null, ownerId: string | null = null, key?: NodeKey) {
    super(key)
    this.__targetType = targetType
    this.__targetId = targetId
    this.__lastKnownName = lastKnownName
    this.__ownerType = ownerType
    this.__ownerId = ownerId
  }

  static getType(): 'mention' {
    return 'mention'
  }

  static clone(node: MentionNode): MentionNode {
    return new MentionNode(node.__targetType, node.__targetId, node.__lastKnownName, node.__ownerType, node.__ownerId, node.__key)
  }

  static importJSON(serialized: SerializedMentionNode): MentionNode {
    return new MentionNode(serialized.targetType, serialized.targetId, serialized.lastKnownName, serialized.ownerType, serialized.ownerId)
  }

  exportJSON(): SerializedMentionNode {
    return {
      type: 'mention',
      version: 1,
      targetType: this.__targetType,
      targetId: this.__targetId,
      lastKnownName: this.__lastKnownName,
      ownerType: this.__ownerType,
      ownerId: this.__ownerId,
    }
  }

  /** The plain-text fallback: the shown name when a Mention is copied into a field that refuses Mentions. */
  getTextContent(): string {
    return this.__lastKnownName
  }

  getTargetType(): MentionTargetType {
    return this.__targetType
  }

  getTargetId(): string {
    return this.__targetId
  }

  getLastKnownName(): string {
    return this.__lastKnownName
  }

  getOwnerType(): MentionOwnerType | null {
    return this.__ownerType
  }

  getOwnerId(): string | null {
    return this.__ownerId
  }

  createDOM(): HTMLElement {
    return globalThis.document.createElement('span')
  }

  updateDOM(): false {
    return false
  }

  /** Atomic: the caret cannot enter the chip, so Backspace and Delete remove it whole. */
  isIsolated(): true {
    return true
  }

  decorate(): ReactElement {
    return <MentionChip targetType={this.__targetType} targetId={this.__targetId} lastKnownName={this.__lastKnownName} />
  }
}

/** Creates a Mention of a target with the name shown at insertion. */
export function $createMentionNode(payload: MentionPayload): MentionNode {
  return new MentionNode(payload.targetType, payload.targetId, payload.lastKnownName, payload.ownerType ?? null, payload.ownerId ?? null)
}

/** True for a Mention node, or null when the node is missing. */
export function $isMentionNode(node: LexicalNode | null | undefined): node is MentionNode {
  return node instanceof MentionNode
}
