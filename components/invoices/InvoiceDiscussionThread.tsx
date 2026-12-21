"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Flag,
  MessageSquare,
  Pencil,
  PlusCircle,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { truncateAddress } from "@/lib/stellar";
import {
  canDeleteComment,
  canEditComment,
  deleteComment,
  filterDiscussionThreads,
  getVisibleCommentContent,
  replaceComment,
  reportComment,
  MAX_COMMENT_LENGTH,
  type DiscussionFilter,
  type DiscussionThread,
} from "@/lib/discussion";
import {
  addDiscussionComment,
  createDiscussionThread,
  deleteDiscussionComment,
  editDiscussionComment,
  fetchInvoiceDiscussions,
  reportDiscussionComment,
  setDiscussionResolved,
} from "@/lib/api/discussion";

interface InvoiceDiscussionThreadProps {
  invoiceId: string;
  issuerAddress: string;
  currentUserAddress?: string | null;
  initialThreads?: DiscussionThread[];
  className?: string;
}

export function InvoiceDiscussionThread({
  invoiceId,
  issuerAddress,
  currentUserAddress,
  initialThreads,
  className,
}: InvoiceDiscussionThreadProps) {
  const [threads, setThreads] = useState<DiscussionThread[]>(() =>
    initialThreads ?? [],
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [postError, setPostError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");
  const [activeFilter, setActiveFilter] = useState<DiscussionFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showNewThread, setShowNewThread] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newContent, setNewContent] = useState("");
  const [replyContent, setReplyContent] = useState<Record<string, string>>({});
  const [reportReason, setReportReason] = useState<Record<string, string>>({});
  const [reportingCommentId, setReportingCommentId] = useState<string | null>(null);

  const isIssuer = currentUserAddress === issuerAddress;

  const refresh = useCallback(async () => {
    setIsLoading(true);
    try {
      const remote = await fetchInvoiceDiscussions(invoiceId);
      setThreads(remote);
      setLoadError(null);
    } catch {
      setLoadError("Could not load discussions. Refresh to try again.");
    } finally {
      setIsLoading(false);
    }
  }, [invoiceId]);

  const hasInitialThreads = Boolean(initialThreads && initialThreads.length > 0);

  useEffect(() => {
    if (hasInitialThreads) return;
    void refresh();
  }, [hasInitialThreads, refresh]);

  const updateThreads = (next: DiscussionThread[]) => setThreads(next);

  const handleCreateThread = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserAddress) return;
    const title = newTitle.trim();
    const content = newContent.trim();
    if (!title || !content) return;

    try {
      const created = await createDiscussionThread(invoiceId, { title, content });
      updateThreads([created, ...threads]);
      setNewTitle("");
      setNewContent("");
      setShowNewThread(false);
      setPostError(null);
    } catch {
      // Keep the draft so a failed post is not lost.
      setPostError("Could not post your question. Your draft was kept.");
    }
  };

  const handleAddReply = async (threadId: string) => {
    if (!currentUserAddress) return;
    const content = replyContent[threadId]?.trim();
    if (!content) return;

    try {
      const created = await addDiscussionComment(invoiceId, threadId, content);
      const target = threads.find((t) => t.id === threadId);
      if (!target) return;
      const updated = { ...target, comments: [...target.comments, created] };
      updateThreads(threads.map((t) => (t.id === threadId ? updated : t)));
      setReplyContent((prev) => ({ ...prev, [threadId]: "" }));
      setPostError(null);
    } catch {
      setPostError("Could not post your reply. Your draft was kept.");
    }
  };

  const handleEditComment = async (threadId: string, commentId: string) => {
    const content = editContent.trim();
    if (!content) return;
    try {
      const updated = await editDiscussionComment(invoiceId, threadId, commentId, content);
      updateThreads(
        threads.map((t) =>
          t.id === threadId ? replaceComment(t, commentId, updated.content) : t,
        ),
      );
      setEditingCommentId(null);
      setEditContent("");
      setPostError(null);
    } catch {
      setPostError("Could not save your edit. Your draft was kept.");
    }
  };

  const handleDeleteComment = async (threadId: string, commentId: string) => {
    try {
      await deleteDiscussionComment(invoiceId, threadId, commentId);
      updateThreads(
        threads.map((t) => (t.id === threadId ? deleteComment(t, commentId) : t)),
      );
      setPostError(null);
    } catch {
      setPostError("Could not delete that comment.");
    }
  };

  const handleToggleResolved = async (thread: DiscussionThread) => {
    if (!currentUserAddress) return;
    try {
      const updated = await setDiscussionResolved(invoiceId, thread.id, !thread.isResolved);
      updateThreads(threads.map((t) => (t.id === thread.id ? updated : t)));
    } catch {
      setPostError("Could not update the thread.");
    }
  };

  const handleReportComment = async (threadId: string, commentId: string) => {
    const reason = reportReason[commentId]?.trim() || "Inappropriate or confidential content";
    try {
      await reportDiscussionComment(invoiceId, threadId, commentId, reason);
      const targetThread = threads.find((t) => t.id === threadId);
      if (targetThread) {
        updateThreads(
          threads.map((t) => (t.id === threadId ? reportComment(t, commentId, reason) : t)),
        );
      }
      setReportingCommentId(null);
    } catch {
      setPostError("Could not submit the report.");
    }
  };

  const filteredThreads = filterDiscussionThreads(threads, activeFilter, searchQuery);

  return (
    <Card className={className} data-testid="invoice-discussion-threads">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-lg">
            <MessageSquare className="h-5 w-5 text-primary" />
            Discussion & Q&A
          </CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">
            Public scoped questions for investors and the verified invoice issuer.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => void refresh()}
            disabled={isLoading}
            className="gap-1.5"
            data-testid="refresh-discussions"
            aria-label="Refresh discussions"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {currentUserAddress ? (
            <Button
              size="sm"
              onClick={() => setShowNewThread(!showNewThread)}
              className="gap-1.5"
              data-testid="new-thread-btn"
            >
              <PlusCircle className="h-4 w-4" />
              {showNewThread ? "Cancel" : "Ask Question"}
            </Button>
          ) : (
            <Badge variant="outline" className="text-muted-foreground" data-testid="auth-required-badge">
              Connect wallet to ask questions
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {loadError && (
          <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900" data-testid="discussion-load-error">
            {loadError}
          </p>
        )}
        {postError && (
          <p role="alert" className="rounded-md border border-red-300 bg-red-50 p-2 text-xs text-red-900" data-testid="discussion-post-error">
            {postError}
          </p>
        )}
        {/* New Thread Composer */}
        {showNewThread && (
          <form
            onSubmit={handleCreateThread}
            className="rounded-lg border p-4 bg-muted/20 space-y-3"
            data-testid="new-thread-form"
          >
            <div className="space-y-1">
              <Label htmlFor="thread-title" className="text-xs font-semibold">
                Question Topic / Title
              </Label>
              <Input
                id="thread-title"
                data-testid="thread-title-input"
                placeholder="e.g. Due date grace period, transport insurance..."
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                maxLength={120}
                required
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <Label htmlFor="thread-content" className="text-xs font-semibold">
                  Details
                </Label>
                <span
                  className="text-[11px] text-muted-foreground"
                  data-testid="char-countdown"
                >
                  {MAX_COMMENT_LENGTH - newContent.length} characters left
                </span>
              </div>
              <Textarea
                id="thread-content"
                data-testid="thread-content-input"
                rows={3}
                placeholder="Ask specific, clear questions regarding this listing..."
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                maxLength={MAX_COMMENT_LENGTH}
                required
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowNewThread(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" data-testid="submit-thread-btn">
                Post Question
              </Button>
            </div>
          </form>
        )}

        {/* Filters and Search Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            value={activeFilter}
            onValueChange={(v) => setActiveFilter(v as DiscussionFilter)}
            className="w-full sm:w-auto"
          >
            <TabsList data-testid="discussion-filter-tabs">
              <TabsTrigger
                value="all"
                data-testid="filter-all"
                onClick={() => setActiveFilter("all")}
              >
                All
              </TabsTrigger>
              <TabsTrigger
                value="unanswered"
                data-testid="filter-unanswered"
                onClick={() => setActiveFilter("unanswered")}
              >
                Unanswered
              </TabsTrigger>
              <TabsTrigger
                value="issuer_reply"
                data-testid="filter-issuer-reply"
                onClick={() => setActiveFilter("issuer_reply")}
              >
                Issuer Replies
              </TabsTrigger>
              <TabsTrigger
                value="resolved"
                data-testid="filter-resolved"
                onClick={() => setActiveFilter("resolved")}
              >
                Resolved
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search threads..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 text-xs h-9"
              data-testid="discussion-search-input"
            />
          </div>
        </div>

        {/* Thread List */}
        {filteredThreads.length === 0 ? (
          <div
            className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground"
            data-testid="no-threads-message"
          >
            No discussion threads match your filter criteria.
          </div>
        ) : (
          <div className="space-y-4" data-testid="threads-list">
            {filteredThreads.map((thread) => (
              <div
                key={thread.id}
                className="rounded-lg border p-4 space-y-3 bg-card"
                data-testid={`thread-card-${thread.id}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-2">
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <span>{thread.title}</span>
                      {thread.isResolved && (
                        <Badge
                          variant="outline"
                          className="text-green-600 border-green-600 text-[10px] gap-1"
                          data-testid="resolved-badge"
                        >
                          <CheckCircle2 className="h-3 w-3" /> Resolved
                        </Badge>
                      )}
                    </h3>
                    <p className="text-[11px] text-muted-foreground">
                      Started by {truncateAddress(thread.authorAddress)} ·{" "}
                      {new Date(thread.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  {(isIssuer || currentUserAddress === thread.authorAddress) && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      data-testid={`toggle-resolve-${thread.id}`}
                      onClick={() => handleToggleResolved(thread)}
                    >
                      {thread.isResolved ? "Reopen Thread" : "Mark Resolved"}
                    </Button>
                  )}
                </div>

                {/* Comments List */}
                <div className="space-y-2.5 pl-2 border-l-2 border-muted">
                  {thread.comments.map((comment) => (
                    <div
                      key={comment.id}
                      className="space-y-1 text-xs"
                      data-testid={`comment-${comment.id}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px] font-medium">
                            {truncateAddress(comment.authorAddress)}
                          </span>
                          {comment.isIssuer && (
                            <Badge
                              className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/20 text-[10px] gap-1 px-1.5 py-0"
                              data-testid="issuer-verified-badge"
                            >
                              <BadgeCheck className="h-3 w-3" /> Verified Issuer
                            </Badge>
                          )}
                          <span className="text-[10px] text-muted-foreground">
                            {new Date(comment.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          {canEditComment(comment, currentUserAddress) && (
                            <Button variant="ghost"
                              type="button"
                              onClick={() => {
                                setEditingCommentId(
                                  editingCommentId === comment.id ? null : comment.id,
                                );
                                setEditContent(comment.content);
                              }}
                              className="text-muted-foreground hover:text-foreground flex items-center gap-0.5 text-[10px]"
                              data-testid={`edit-btn-${comment.id}`}
                            >
                              <Pencil className="h-2.5 w-2.5" /> Edit
                            </Button>
                          )}
                          {canDeleteComment(comment, currentUserAddress) && (
                            <Button variant="ghost"
                              type="button"
                              onClick={() => void handleDeleteComment(thread.id, comment.id)}
                              className="text-muted-foreground hover:text-destructive flex items-center gap-0.5 text-[10px]"
                              data-testid={`delete-btn-${comment.id}`}
                            >
                              <Trash2 className="h-2.5 w-2.5" /> Delete
                            </Button>
                          )}
                          {currentUserAddress && (
                            <Button variant="ghost"
                              type="button"
                              onClick={() =>
                                setReportingCommentId(
                                  reportingCommentId === comment.id ? null : comment.id,
                                )
                              }
                              className="text-muted-foreground hover:text-destructive flex items-center gap-0.5 text-[10px]"
                              data-testid={`report-btn-${comment.id}`}
                            >
                              <Flag className="h-2.5 w-2.5" /> Report
                            </Button>
                          )}
                        </div>
                      </div>

                      <p
                        className={`text-foreground/90 ${
                          comment.moderationStatus === "pending_review"
                            ? "italic text-muted-foreground"
                            : ""
                        }`}
                        data-testid={`comment-content-${comment.id}`}
                      >
                        {getVisibleCommentContent(comment, false, currentUserAddress ?? undefined)}
                      </p>

                      {editingCommentId === comment.id && (
                        <div className="mt-2 flex gap-2" data-testid={`edit-form-${comment.id}`}>
                          <Input
                            value={editContent}
                            onChange={(e) => setEditContent(e.target.value)}
                            maxLength={MAX_COMMENT_LENGTH}
                            className="h-7 text-xs"
                            aria-label="Edit comment"
                            data-testid={`edit-input-${comment.id}`}
                          />
                          <Button
                            size="sm"
                            className="h-7 text-[10px]"
                            onClick={() => void handleEditComment(thread.id, comment.id)}
                            data-testid={`save-edit-${comment.id}`}
                          >
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-[10px]"
                            onClick={() => setEditingCommentId(null)}
                          >
                            Cancel
                          </Button>
                        </div>
                      )}

                      {/* Moderation report form */}
                      {reportingCommentId === comment.id && (
                        <div className="mt-2 rounded border border-destructive/30 bg-destructive/5 p-2 space-y-2">
                          <p className="font-semibold text-destructive text-[11px] flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3" /> Report Comment to Moderators
                          </p>
                          <Input
                            placeholder="Reason (e.g. offensive, confidential info)..."
                            value={reportReason[comment.id] || ""}
                            onChange={(e) =>
                              setReportReason({ ...reportReason, [comment.id]: e.target.value })
                            }
                            className="h-7 text-xs"
                            data-testid={`report-reason-input-${comment.id}`}
                          />
                          <div className="flex justify-end gap-1.5">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 text-[10px]"
                              onClick={() => setReportingCommentId(null)}
                            >
                              Cancel
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              className="h-6 text-[10px]"
                              onClick={() => handleReportComment(thread.id, comment.id)}
                              data-testid={`confirm-report-${comment.id}`}
                            >
                              Submit Report
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Reply Composer */}
                {currentUserAddress && (
                  <div className="pt-2 flex gap-2" data-testid={`reply-composer-${thread.id}`}>
                    <Input
                      placeholder={
                        isIssuer ? "Reply as verified issuer..." : "Post a reply..."
                      }
                      value={replyContent[thread.id] || ""}
                      onChange={(e) =>
                        setReplyContent({ ...replyContent, [thread.id]: e.target.value })
                      }
                      maxLength={MAX_COMMENT_LENGTH}
                      className="text-xs h-8"
                      data-testid={`reply-input-${thread.id}`}
                    />
                    <Button
                      size="sm"
                      className="h-8 text-xs shrink-0"
                      onClick={() => handleAddReply(thread.id)}
                      data-testid={`reply-submit-${thread.id}`}
                    >
                      Reply
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
