-- Support conversations become tickets: a number, a title, a state, a responsible person, files and notes.
ALTER TABLE chats ADD COLUMN no INTEGER;
ALTER TABLE chats ADD COLUMN title TEXT;
ALTER TABLE chats ADD COLUMN kind TEXT NOT NULL DEFAULT 'question';
ALTER TABLE chats ADD COLUMN status TEXT NOT NULL DEFAULT 'open';
ALTER TABLE chats ADD COLUMN assignee TEXT REFERENCES accounts(id);
ALTER TABLE chats ADD COLUMN created_at TEXT;
ALTER TABLE chats ADD COLUMN updated_at TEXT;
ALTER TABLE chats ADD COLUMN closed_at TEXT;
ALTER TABLE chat_messages ADD COLUMN kind TEXT NOT NULL DEFAULT 'msg';
ALTER TABLE chat_messages ADD COLUMN file_id TEXT REFERENCES files(id);
CREATE INDEX chat_messages_chat ON chat_messages(chat_id);
CREATE INDEX chats_assignee ON chats(assignee);
CREATE TABLE chat_reads (
  chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  seen_at TEXT NOT NULL,
  PRIMARY KEY (chat_id, account_id)
);
UPDATE chats SET no=rowid,
  created_at=(SELECT MIN(at) FROM chat_messages WHERE chat_id=chats.id),
  updated_at=(SELECT MAX(at) FROM chat_messages WHERE chat_id=chats.id),
  status=CASE WHEN (SELECT account_id FROM chat_messages m WHERE m.chat_id=chats.id ORDER BY m.rowid DESC LIMIT 1)=chats.account_id THEN 'open' ELSE 'waiting' END;
-- Old conversations start as read, so nobody gets a badge for messages from before this change.
INSERT INTO chat_reads
  SELECT c.id,a.id,c.updated_at FROM chats c JOIN accounts a ON a.id=c.account_id OR a.kind IN ('admin','support') WHERE c.updated_at IS NOT NULL;
