import mongoose, { Schema, Document, Types } from 'mongoose';

export interface ICommit extends Document {
  repoId: Types.ObjectId;
  hash: string;
  author: string;
  email: string;
  date: Date;
  message: string;
  repoName: string;
  repoPath: string;
}

const CommitSchema = new Schema<ICommit>({
  repoId: { type: Schema.Types.ObjectId, ref: 'Repo', required: true },
  hash: { type: String, required: true },
  author: { type: String, required: true },
  email: { type: String, required: true },
  date: { type: Date, required: true },
  message: { type: String, required: true },
  repoName: { type: String, required: true },
  repoPath: { type: String, required: true }
});

CommitSchema.index({ repoId: 1, hash: 1 }, { unique: true });
CommitSchema.index({ date: -1 });

export const Commit = mongoose.model<ICommit>('Commit', CommitSchema);
