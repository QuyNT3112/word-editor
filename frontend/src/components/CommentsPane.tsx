import React, { useState } from 'react';
import { Check, MessageSquare, Trash2, X } from 'lucide-react';
import { api } from '../services/api';
import { useEditorStore } from '../stores/useEditorStore';

export const CommentsPane: React.FC = () => {
  const { showCommentsPane, toggleCommentsPane, tabs, activeTabId, updateActiveDocument } = useEditorStore();
  const activeDoc = tabs.find((t) => t.tabId === activeTabId)?.document;
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  if (!showCommentsPane || !activeDoc) return null;

  const comments = activeDoc.comments || [];

  const handleToggleResolve = async (commentId: string, resolved: boolean) => {
    const updated = await api.updateComment(activeDoc.id, commentId, { resolved: !resolved });
    updateActiveDocument(
      (doc) => ({
        ...doc,
        comments: doc.comments.map((c) => (c.id === commentId ? updated : c)),
      }),
      false
    );
  };

  const handleSaveEdit = async (commentId: string) => {
    const updated = await api.updateComment(activeDoc.id, commentId, { content: draft });
    updateActiveDocument(
      (doc) => ({
        ...doc,
        comments: doc.comments.map((c) => (c.id === commentId ? updated : c)),
      }),
      false
    );
    setEditingId(null);
  };

  const handleDelete = async (commentId: string) => {
    await api.deleteComment(activeDoc.id, commentId);
    updateActiveDocument(
      (doc) => ({
        ...doc,
        comments: doc.comments.filter((c) => c.id !== commentId),
      }),
      false
    );
  };

  return (
    <aside className="no-print w-72 bg-white border-l border-gray-300 flex flex-col shrink-0">
      <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
        <span className="text-xs font-semibold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
          <MessageSquare className="w-3.5 h-3.5 text-amber-600" /> Comments ({comments.length})
        </span>
        <button onClick={toggleCommentsPane} className="p-0.5 rounded hover:bg-gray-100 text-gray-500">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
        {comments.length === 0 ? (
          <p className="text-gray-400">Select text and click "New Comment" in the Review tab.</p>
        ) : (
          comments.map((cm) => (
            <div
              key={cm.id}
              className={`p-2.5 rounded border ${
                cm.resolved ? 'bg-gray-50 border-gray-200 opacity-70' : 'bg-amber-50/50 border-amber-200'
              }`}
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-gray-800">{cm.author}</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => handleToggleResolve(cm.id, cm.resolved)}
                    title={cm.resolved ? 'Reopen' : 'Resolve'}
                    className="p-1 rounded hover:bg-white text-emerald-600"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => handleDelete(cm.id)}
                    title="Delete comment"
                    className="p-1 rounded hover:bg-white text-red-600"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
              {cm.anchor_text && (
                <div className="text-[10px] text-gray-500 italic border-l-2 border-amber-400 pl-1.5 mb-1.5 truncate">
                  "{cm.anchor_text}"
                </div>
              )}
              {editingId === cm.id ? (
                <div className="space-y-1">
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    className="w-full border border-gray-300 rounded p-1 text-xs"
                    rows={2}
                  />
                  <div className="flex gap-1 justify-end">
                    <button onClick={() => setEditingId(null)} className="px-2 py-0.5 text-gray-600">
                      Cancel
                    </button>
                    <button
                      onClick={() => handleSaveEdit(cm.id)}
                      className="px-2 py-0.5 bg-[#185ABD] text-white rounded"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <p
                  onClick={() => {
                    setEditingId(cm.id);
                    setDraft(cm.content);
                  }}
                  className="text-gray-700 cursor-pointer hover:underline"
                  title="Click to edit"
                >
                  {cm.content}
                </p>
              )}
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
