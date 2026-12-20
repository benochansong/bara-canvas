import { Command, type EditState } from './layers'
import { requireLayer } from '../layer/tree'
export type TransactionState =
  'Idle' | 'Active' | 'Committing' | 'Committed' | 'RollingBack' | 'RolledBack' | 'Failed'
export class Transaction {
  readonly id = crypto.randomUUID()
  private status: TransactionState = 'Idle'
  private commands: Command[] = []
  private initial!: EditState
  private draft!: EditState
  getTransactionState() {
    return this.status
  }
  get current() {
    requireLayer(this.status === 'Active', 'historyError')
    return this.draft
  }
  beginTransaction(initial: EditState) {
    requireLayer(this.status === 'Idle', 'historyError')
    this.initial = this.draft = initial
    this.status = 'Active'
  }
  executeCommand(command: Command) {
    requireLayer(this.status === 'Active', 'historyError')
    try {
      this.draft = command.execute(this.draft)
      this.commands.push(command)
    } catch (error) {
      this.rollbackTransaction()
      this.status = 'Failed'
      throw error
    }
  }
  rollbackTransaction() {
    requireLayer(this.status === 'Active' || this.status === 'Committing', 'historyError')
    this.status = 'RollingBack'
    try {
      this.draft = this.commands.reduceRight((s, c) => c.undo(s), this.draft)
    } finally {
      this.draft = this.initial
      this.commands = []
      this.status = 'RolledBack'
    }
    return this.initial
  }
  cancelTransaction() {
    return this.rollbackTransaction()
  }
  commitTransaction() {
    requireLayer(this.status === 'Active', 'historyError')
    this.status = 'Committing'
    try {
      const command = this.commands.length
        ? new Command('batch', this.initial, this.draft, Object.freeze(this.commands.slice()))
        : undefined
      this.status = 'Committed'
      return command
    } catch (error) {
      this.rollbackTransaction()
      this.status = 'Failed'
      throw error
    }
  }
}
