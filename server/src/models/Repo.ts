import mongoose, { Schema, Document } from 'mongoose';

export interface IRepo extends Document {
  path: string;
  name: string;
  claudeMdPath?: string;
  lastScanned: Date;
}

const RepoSchema = new Schema<IRepo>({
  path: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  claudeMdPath: { type: String },
  lastScanned: { type: Date, default: Date.now }
});

export const Repo = mongoose.model<IRepo>('Repo', RepoSchema);
