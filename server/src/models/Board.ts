import { Schema, model } from 'mongoose';

export type Role = 'owner' | 'editor' | 'viewer';

const memberSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['owner', 'editor', 'viewer'], required: true },
  },
  { _id: false }
);

const boardSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    members: { type: [memberSchema], default: [] },
    // the role given to anyone who joins through the link
    defaultRole: { type: String, enum: ['editor', 'viewer'], default: 'editor' },
  },
  { timestamps: true }
);

export const Board = model('Board', boardSchema);