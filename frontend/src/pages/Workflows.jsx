import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  FlowArrow,
  Plus,
  PencilSimple,
  Trash,
  Play,
  X,
  ArrowDown,
  ArrowUp,
  CheckCircle,
  WarningCircle,
  Copy,
  Lightning,
  Funnel,
  ClockCounterClockwise,
  SkipForward,
  CaretDown,
  CaretRight,
} from "@phosphor-icons/react";
import { api } from "@/lib/api";
import { TOOLS, TOOL_ORDER } from "@/lib/tools";
import { Markdown } from "@/components/Markdown";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const RUNNABLE_TOOLS = TOOL_ORDER;

export default function Workflows() {
  const [workflows, setWorkflows] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [editing, setEditing] = useState(null);
  const [running, setRunning] = useState(null);
  const [viewingRuns, setViewingRuns] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const [{ data: wfs }, { data: tpls }] = await Promise.all([
        api.get("/workflows"),
        api.get("/workflows/templates"),
      ]);
      setWorkflows(wfs);
      setTemplates(tpls);
    } catch {
      toast.error("Failed to load workflows");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const remove = async (id) => {
    try {
      await api.delete(`/workflows/${id}`);
      setWorkflows((xs) => xs.filter((w) => w.workflow_id !== id));
      toast.success("Workflow deleted");
    } catch {
      toast.error("Could not delete");
    }
  };

  const applyTemplate = (tpl) => {
    setEditing({
      _fromTemplate: true,
      name: tpl.name,
      description: tpl.description,
      steps: tpl.steps,
    });
  };

  if (editing) {
    return (
      <WorkflowEditor
        workflow={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          load();
        }}
      />
    );
  }
  if (running) {
    return <WorkflowRunner workflow={running} onClose={() => setRunning(null)} />;
  }
  if (viewingRuns) {
    return <WorkflowRunsHistory workflow={viewingRuns} onClose={() => setViewingRuns(null)} />;
  }

  return (
    <div className="h-full overflow-y-auto pt-14 md:pt-0">
      <div className="max-w-6xl mx-auto px-6 md:px-10 py-10">
        <div className="flex items-start justify-between gap-4 mb-8">
          <div>
            <div className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-3">
              Workspace · Workflow Automation
            </div>
            <h1 className="font-heading text-4xl tracking-tighter mb-2">Workflows</h1>
            <p className="text-zinc-500 max-w-2xl text-sm">
              Chain AI tools into reusable multi-step flows. Pipe each step's output into the next with{" "}
              <code className="text-[#00F3FF]">{`{{previous}}`}</code> and add conditional branching to skip steps.
            </p>
          </div>
          <button
            onClick={() => setEditing("new")}
            data-testid="new-workflow"
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_24px_rgba(0,243,255,0.25)] transition-all text-sm"
          >
            <Plus size={14} /> New workflow
          </button>
        </div>

        {/* Templates */}
        {templates.length > 0 && (
          <div className="mb-10">
            <div className="flex items-baseline justify-between mb-3">
              <h2 className="font-heading text-xl tracking-tight flex items-center gap-2">
                <Lightning size={16} className="text-[#00F3FF]" weight="duotone" /> Templates
              </h2>
              <span className="text-xs text-zinc-500">Click to start from a preset</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-3">
              {templates.map((t) => (
                <button
                  key={t.template_id}
                  onClick={() => applyTemplate(t)}
                  data-testid={`tpl-${t.template_id}`}
                  className="text-left surface rounded-lg p-4 hover-neon transition-all"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] flex items-center justify-center shrink-0">
                      <Lightning size={16} weight="duotone" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="font-heading text-base tracking-tight">{t.name}</h3>
                        <span className="text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                          {t.category}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-1">{t.description}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {t.steps.map((s, i) => {
                          const meta = TOOLS[s.tool];
                          const Icon = meta?.icon || FlowArrow;
                          return (
                            <span
                              key={s.step_id}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-white/10 text-[10px] text-zinc-400"
                            >
                              <Icon size={10} weight="duotone" /> {meta?.label || s.tool}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* User workflows */}
        <h2 className="font-heading text-xl tracking-tight mb-3 flex items-center gap-2">
          <FlowArrow size={16} className="text-[#00F3FF]" weight="duotone" /> Your workflows
        </h2>
        {loading ? (
          <div className="text-sm text-zinc-500">Loading…</div>
        ) : workflows.length === 0 ? (
          <div className="surface rounded-lg p-10 text-center">
            <FlowArrow size={32} className="mx-auto text-[#00F3FF] mb-3" weight="duotone" />
            <h3 className="font-heading text-lg mb-1">No workflows yet</h3>
            <p className="text-sm text-zinc-500 mb-5">
              Use a template above or create your own multi-step automation.
            </p>
            <button
              onClick={() => setEditing("new")}
              data-testid="empty-new-workflow"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 text-sm"
            >
              <Plus size={14} /> Create workflow
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {workflows.map((w) => (
              <div
                key={w.workflow_id}
                data-testid={`wf-row-${w.workflow_id}`}
                className="surface rounded-lg p-5 hover-neon transition-all"
              >
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] flex items-center justify-center shrink-0">
                    <FlowArrow size={18} weight="duotone" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-heading text-lg tracking-tight">{w.name}</h3>
                    {w.description && (
                      <p className="text-sm text-zinc-500 mt-0.5 truncate">{w.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 mt-3">
                      {w.steps.map((s, i) => {
                        const meta = TOOLS[s.tool];
                        const Icon = meta?.icon || FlowArrow;
                        const hasCond =
                          s.condition && s.condition.type && s.condition.type !== "always";
                        return (
                          <div key={s.step_id} className="flex items-center gap-1.5">
                            {i > 0 && (
                              <ArrowDown size={10} className="text-zinc-600 rotate-[-90deg]" />
                            )}
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-white/10 text-[10px] text-zinc-400">
                              <Icon size={10} weight="duotone" /> {meta?.label || s.tool}
                              {hasCond && (
                                <Funnel size={10} className="text-amber-300 ml-1" title="conditional" />
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => setRunning(w)}
                      data-testid={`wf-run-${w.workflow_id}`}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md border border-[#00F3FF]/40 text-[#00F3FF] hover:bg-[#00F3FF]/10 text-xs"
                    >
                      <Play size={12} weight="fill" /> Run
                    </button>
                    <button
                      onClick={() => setViewingRuns(w)}
                      data-testid={`wf-runs-${w.workflow_id}`}
                      className="p-1.5 rounded hover:bg-white/5 text-zinc-400 hover:text-white"
                      title="Run history"
                    >
                      <ClockCounterClockwise size={14} />
                    </button>
                    <button
                      onClick={() => setEditing(w)}
                      data-testid={`wf-edit-${w.workflow_id}`}
                      className="p-1.5 rounded hover:bg-white/5 text-zinc-400 hover:text-white"
                    >
                      <PencilSimple size={14} />
                    </button>
                    <button
                      onClick={() => remove(w.workflow_id)}
                      data-testid={`wf-delete-${w.workflow_id}`}
                      className="p-1.5 rounded hover:bg-white/5 text-zinc-400 hover:text-red-400"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function makeStep() {
  return {
    step_id: `step_${Math.random().toString(36).slice(2, 10)}`,
    tool: "chat",
    prompt_template: "",
    config: {},
    condition: { type: "always", pattern: "" },
  };
}

function WorkflowEditor({ workflow, onClose, onSaved }) {
  const fromTemplate = workflow?._fromTemplate;
  const isExistingWorkflow = workflow && !fromTemplate;
  const [name, setName] = useState(workflow?.name || "");
  const [description, setDescription] = useState(workflow?.description || "");
  const [steps, setSteps] = useState(
    workflow?.steps?.length
      ? workflow.steps.map((s) => ({
          ...s,
          condition: s.condition || { type: "always", pattern: "" },
        }))
      : [makeStep()],
  );
  const [saving, setSaving] = useState(false);

  const updateStep = (i, patch) =>
    setSteps((xs) => xs.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const moveStep = (i, delta) => {
    setSteps((xs) => {
      const j = i + delta;
      if (j < 0 || j >= xs.length) return xs;
      const out = [...xs];
      [out[i], out[j]] = [out[j], out[i]];
      return out;
    });
  };

  const save = async () => {
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    if (steps.some((s) => !s.prompt_template.trim())) {
      toast.error("Every step needs a prompt template");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || null,
        steps: steps.map((s) => ({
          step_id: s.step_id,
          tool: s.tool,
          prompt_template: s.prompt_template,
          config: s.config || {},
          condition: s.condition?.type
            ? {
                type: s.condition.type,
                pattern: s.condition.pattern || null,
              }
            : null,
        })),
      };
      if (isExistingWorkflow) {
        await api.patch(`/workflows/${workflow.workflow_id}`, payload);
        toast.success("Workflow updated");
      } else {
        await api.post("/workflows", payload);
        toast.success("Workflow created");
      }
      onSaved();
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto pt-14 md:pt-0">
      <div className="max-w-3xl mx-auto px-6 md:px-10 py-10">
        <button
          onClick={onClose}
          data-testid="wf-cancel"
          className="text-xs text-zinc-500 hover:text-white mb-4 inline-flex items-center gap-1"
        >
          <X size={12} /> Cancel
        </button>
        <h1 className="font-heading text-3xl tracking-tighter mb-6">
          {isExistingWorkflow ? "Edit workflow" : fromTemplate ? "New workflow (from template)" : "New workflow"}
        </h1>

        <div className="space-y-4">
          <div>
            <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-2 block">
              Name
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Blog post from topic"
              data-testid="wf-name"
              className="w-full px-3 py-2.5 bg-[#0B0B10] border border-white/10 rounded-md text-sm focus:outline-none focus:border-[#00F3FF]"
            />
          </div>
          <div>
            <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-2 block">
              Description (optional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What does this workflow do?"
              data-testid="wf-description"
              className="w-full px-3 py-2.5 bg-[#0B0B10] border border-white/10 rounded-md text-sm focus:outline-none focus:border-[#00F3FF] resize-none"
            />
          </div>
        </div>

        <div className="mt-8">
          <div className="flex items-baseline justify-between mb-3">
            <h2 className="font-heading text-lg tracking-tight">Steps</h2>
            <button
              onClick={() => setSteps((xs) => [...xs, makeStep()])}
              data-testid="wf-add-step"
              className="text-xs text-[#00F3FF] hover:underline inline-flex items-center gap-1"
            >
              <Plus size={12} /> Add step
            </button>
          </div>

          <div className="space-y-4">
            {steps.map((s, i) => (
              <StepEditor
                key={s.step_id}
                step={s}
                index={i}
                total={steps.length}
                onChange={(patch) => updateStep(i, patch)}
                onRemove={() => setSteps((xs) => xs.filter((_, j) => j !== i))}
                onMoveUp={() => moveStep(i, -1)}
                onMoveDown={() => moveStep(i, 1)}
              />
            ))}
          </div>
        </div>

        <div className="mt-8 flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 text-sm text-zinc-400 hover:text-white">
            Cancel
          </button>
          <button
            onClick={save}
            disabled={saving}
            data-testid="wf-save"
            className="px-6 py-2 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_24px_rgba(0,243,255,0.25)] text-sm disabled:opacity-50"
          >
            {saving ? "Saving…" : isExistingWorkflow ? "Save changes" : "Create workflow"}
          </button>
        </div>
      </div>
    </div>
  );
}

function StepEditor({ step, index, total, onChange, onRemove, onMoveUp, onMoveDown }) {
  const [showCond, setShowCond] = useState(
    step.condition?.type && step.condition.type !== "always",
  );
  const cond = step.condition || { type: "always", pattern: "" };

  return (
    <div className="surface rounded-lg p-4" data-testid={`wf-step-${index}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] flex items-center justify-center text-xs font-mono">
            {index + 1}
          </span>
          <select
            value={step.tool}
            onChange={(e) => onChange({ tool: e.target.value })}
            data-testid={`wf-step-${index}-tool`}
            className="bg-[#05050A] border border-white/10 rounded-md text-xs px-2 py-1.5 focus:outline-none focus:border-[#00F3FF]"
          >
            {RUNNABLE_TOOLS.map((k) => (
              <option key={k} value={k}>
                {TOOLS[k].label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1">
          <button
            disabled={index === 0}
            onClick={onMoveUp}
            data-testid={`wf-step-${index}-up`}
            className="p-1 rounded hover:bg-white/5 text-zinc-400 hover:text-white disabled:opacity-30"
            title="Move up"
          >
            <ArrowUp size={12} />
          </button>
          <button
            disabled={index === total - 1}
            onClick={onMoveDown}
            data-testid={`wf-step-${index}-down`}
            className="p-1 rounded hover:bg-white/5 text-zinc-400 hover:text-white disabled:opacity-30"
            title="Move down"
          >
            <ArrowDown size={12} />
          </button>
          {total > 1 && (
            <button
              onClick={onRemove}
              data-testid={`wf-step-${index}-remove`}
              className="p-1 rounded hover:bg-white/5 text-zinc-400 hover:text-red-400"
            >
              <Trash size={12} />
            </button>
          )}
        </div>
      </div>
      <textarea
        rows={3}
        value={step.prompt_template}
        onChange={(e) => onChange({ prompt_template: e.target.value })}
        placeholder={
          index === 0
            ? "Use {{input}} for the workflow input. e.g. 'Write a 5-bullet outline about {{input}}'"
            : "Use {{previous}} for the previous step's output. e.g. 'Expand this outline into a blog: {{previous}}'"
        }
        data-testid={`wf-step-${index}-template`}
        className="w-full px-3 py-2 bg-[#05050A] border border-white/10 rounded-md text-sm focus:outline-none focus:border-[#00F3FF] resize-none font-mono"
      />
      {/* Conditional branching */}
      <div className="mt-3">
        <button
          onClick={() => {
            const next = !showCond;
            setShowCond(next);
            if (!next) onChange({ condition: { type: "always", pattern: "" } });
          }}
          data-testid={`wf-step-${index}-cond-toggle`}
          className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-zinc-500 hover:text-[#00F3FF]"
        >
          {showCond ? <CaretDown size={10} /> : <CaretRight size={10} />}
          <Funnel size={10} /> Conditional execution
        </button>
        {showCond && (
          <div className="mt-2 flex items-center gap-2">
            <select
              value={cond.type}
              onChange={(e) =>
                onChange({ condition: { ...cond, type: e.target.value } })
              }
              data-testid={`wf-step-${index}-cond-type`}
              className="bg-[#05050A] border border-white/10 rounded-md text-xs px-2 py-1.5 focus:outline-none focus:border-[#00F3FF]"
            >
              <option value="always">Always run</option>
              <option value="contains">Run if previous contains…</option>
              <option value="not_contains">Run if previous does NOT contain…</option>
              <option value="regex">Run if previous matches regex…</option>
            </select>
            {cond.type !== "always" && (
              <input
                value={cond.pattern || ""}
                onChange={(e) =>
                  onChange({ condition: { ...cond, pattern: e.target.value } })
                }
                placeholder={cond.type === "regex" ? "/pattern/" : "text snippet"}
                data-testid={`wf-step-${index}-cond-pattern`}
                className="flex-1 px-2 py-1.5 bg-[#05050A] border border-white/10 rounded text-xs placeholder:text-zinc-600 focus:outline-none focus:border-[#00F3FF] font-mono"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function WorkflowRunner({ workflow, onClose }) {
  const [input, setInput] = useState("");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);

  const run = async () => {
    if (!input.trim()) {
      toast.error("Provide an input for the workflow");
      return;
    }
    setRunning(true);
    setResult(null);
    try {
      const { data } = await api.post(`/workflows/${workflow.workflow_id}/run`, { input });
      setResult(data);
      if (data.status === "error") {
        toast.error(data.error || "Workflow failed");
      } else {
        toast.success("Workflow completed");
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Workflow failed");
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto pt-14 md:pt-0">
      <div className="max-w-4xl mx-auto px-6 md:px-10 py-10">
        <button
          onClick={onClose}
          data-testid="wf-runner-close"
          className="text-xs text-zinc-500 hover:text-white mb-4 inline-flex items-center gap-1"
        >
          <X size={12} /> Back
        </button>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] flex items-center justify-center">
            <FlowArrow size={22} weight="duotone" />
          </div>
          <div>
            <h1 className="font-heading text-2xl tracking-tighter">{workflow.name}</h1>
            <p className="text-xs text-zinc-500">
              {workflow.steps.length} step{workflow.steps.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>

        <div className="surface rounded-lg p-5 mb-6">
          <label className="text-[10px] uppercase tracking-[0.2em] text-zinc-500 mb-2 block">
            Workflow input
          </label>
          <textarea
            rows={3}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Provide the starting input (will replace {{input}} in step prompts)…"
            data-testid="wf-runner-input"
            className="w-full px-3 py-2 bg-[#05050A] border border-white/10 rounded-md text-sm focus:outline-none focus:border-[#00F3FF] resize-none"
          />
          <div className="mt-3 flex justify-end">
            <button
              onClick={run}
              disabled={running}
              data-testid="wf-runner-run"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-[#00F3FF] text-[#00F3FF] hover:bg-[#00F3FF]/10 hover:shadow-[0_0_24px_rgba(0,243,255,0.25)] text-sm disabled:opacity-50"
            >
              {running ? (
                <>
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#00F3FF]" style={{ animationDelay: "0s" }} />
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#00F3FF]" style={{ animationDelay: "0.2s" }} />
                  <span className="typing-dot w-1.5 h-1.5 rounded-full bg-[#00F3FF]" style={{ animationDelay: "0.4s" }} />
                  Running
                </>
              ) : (
                <>
                  <Play size={12} weight="fill" /> Run workflow
                </>
              )}
            </button>
          </div>
        </div>

        {result && (
          <div className="space-y-4" data-testid="wf-runner-result">
            <div className="flex items-center gap-2 text-sm">
              {result.status === "success" ? (
                <CheckCircle size={16} weight="fill" className="text-[#00F3FF]" />
              ) : (
                <WarningCircle size={16} weight="fill" className="text-red-400" />
              )}
              <span className="font-mono text-xs">
                {result.status.toUpperCase()} · {result.results.length}/{workflow.steps.length} steps recorded
              </span>
            </div>
            {result.error && (
              <div className="surface rounded-lg p-4 border border-red-500/30 bg-red-500/[0.05] text-sm text-red-300">
                {result.error}
              </div>
            )}
            {result.results.map((r) => {
              const meta = TOOLS[r.tool];
              const Icon = meta?.icon || FlowArrow;
              if (r.skipped) {
                return (
                  <div
                    key={r.step_id}
                    className="surface rounded-lg p-4 border border-amber-400/30 bg-amber-400/[0.04]"
                    data-testid={`wf-result-step-${r.index}`}
                  >
                    <div className="flex items-center gap-2 text-sm">
                      <span className="w-6 h-6 rounded-full bg-amber-400/10 border border-amber-400/40 text-amber-300 flex items-center justify-center text-xs font-mono">
                        {r.index}
                      </span>
                      <Icon size={14} weight="duotone" className="text-amber-300" />
                      <span className="font-heading">{meta?.label}</span>
                      <SkipForward size={12} className="text-amber-300" />
                      <span className="text-xs text-amber-300">Skipped</span>
                    </div>
                    {r.skip_reason && (
                      <p className="text-xs text-zinc-500 mt-2 pl-8">{r.skip_reason}</p>
                    )}
                  </div>
                );
              }
              return (
                <div
                  key={r.step_id}
                  className="surface rounded-lg p-5"
                  data-testid={`wf-result-step-${r.index}`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] flex items-center justify-center text-xs font-mono">
                        {r.index}
                      </span>
                      <Icon size={14} weight="duotone" className="text-[#00F3FF]" />
                      <span className="text-sm font-heading">{meta?.label}</span>
                      <span className="text-[10px] font-mono text-zinc-600">
                        {r.provider}/{r.model}
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(r.output);
                        toast.success("Copied");
                      }}
                      data-testid={`wf-result-copy-${r.index}`}
                      className="text-xs text-zinc-500 hover:text-[#00F3FF] inline-flex items-center gap-1"
                    >
                      <Copy size={12} /> Copy
                    </button>
                  </div>
                  <Markdown>{r.output}</Markdown>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

function WorkflowRunsHistory({ workflow, onClose }) {
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState({});

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get(`/workflows/${workflow.workflow_id}/runs`);
        setRuns(data);
      } catch {
        toast.error("Could not load runs");
      } finally {
        setLoading(false);
      }
    })();
  }, [workflow.workflow_id]);

  return (
    <div className="h-full overflow-y-auto pt-14 md:pt-0">
      <div className="max-w-4xl mx-auto px-6 md:px-10 py-10">
        <button
          onClick={onClose}
          data-testid="wf-runs-close"
          className="text-xs text-zinc-500 hover:text-white mb-4 inline-flex items-center gap-1"
        >
          <X size={12} /> Back
        </button>
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-md bg-[#00F3FF]/10 border border-[#00F3FF]/30 text-[#00F3FF] flex items-center justify-center">
            <ClockCounterClockwise size={22} weight="duotone" />
          </div>
          <div>
            <h1 className="font-heading text-2xl tracking-tighter">{workflow.name}</h1>
            <p className="text-xs text-zinc-500">Execution history</p>
          </div>
        </div>

        {loading ? (
          <div className="text-sm text-zinc-500">Loading…</div>
        ) : runs.length === 0 ? (
          <div className="surface rounded-lg p-10 text-center text-sm text-zinc-500">
            No runs yet.
          </div>
        ) : (
          <div className="space-y-3" data-testid="wf-runs-list">
            {runs.map((r) => (
              <div key={r.run_id} className="surface rounded-lg overflow-hidden">
                <button
                  onClick={() =>
                    setExpanded((e) => ({ ...e, [r.run_id]: !e[r.run_id] }))
                  }
                  data-testid={`wf-run-toggle-${r.run_id}`}
                  className="w-full px-4 py-3 flex items-center gap-3 hover:bg-white/[0.02] text-left"
                >
                  {r.status === "success" ? (
                    <CheckCircle size={14} weight="fill" className="text-[#00F3FF] shrink-0" />
                  ) : (
                    <WarningCircle size={14} weight="fill" className="text-red-400 shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm truncate">{r.input}</div>
                    <div className="text-[11px] text-zinc-500 mt-0.5">
                      {new Date(r.started_at).toLocaleString()} · {r.results.length} step
                      {r.results.length === 1 ? "" : "s"}
                    </div>
                  </div>
                  {expanded[r.run_id] ? (
                    <CaretDown size={12} className="text-zinc-500" />
                  ) : (
                    <CaretRight size={12} className="text-zinc-500" />
                  )}
                </button>
                {expanded[r.run_id] && (
                  <div className="px-4 pb-4 space-y-2 border-t border-white/5 pt-3">
                    {r.error && (
                      <div className="text-xs text-red-300 mb-2">{r.error}</div>
                    )}
                    {r.results.map((s) => {
                      const meta = TOOLS[s.tool];
                      const Icon = meta?.icon || FlowArrow;
                      return (
                        <div
                          key={s.step_id}
                          className={cn(
                            "border rounded-md p-3 text-xs",
                            s.skipped
                              ? "border-amber-400/30 bg-amber-400/[0.04]"
                              : "border-white/10 bg-[#05050A]/60",
                          )}
                        >
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-mono text-zinc-500">#{s.index}</span>
                            <Icon size={12} weight="duotone" className="text-[#00F3FF]" />
                            <span>{meta?.label || s.tool}</span>
                            {s.skipped && (
                              <span className="ml-auto text-amber-300 inline-flex items-center gap-1">
                                <SkipForward size={10} /> skipped
                              </span>
                            )}
                          </div>
                          {s.output && (
                            <div className="text-zinc-400 line-clamp-4 whitespace-pre-wrap">
                              {s.output.slice(0, 400)}
                              {s.output.length > 400 ? "…" : ""}
                            </div>
                          )}
                          {s.skip_reason && (
                            <div className="text-zinc-500">{s.skip_reason}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
