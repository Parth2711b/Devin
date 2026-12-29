import { useEffect, useState } from 'react';
import { ReactFlow, Background, Controls, addEdge, useNodesState, useEdgesState, Position } from '@xyflow/react';
import type { Node, Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { api } from '../api/client';

type Part = { id: string; label: string; type?: string; detail?: string; status?: string; x?: number; y?: number };
type Link = { source: string; target: string; label?: string };
type Design = { nodes: Part[]; edges: Link[] };
const columns = ['client', 'service', 'data', 'external'];

const styleFor = (status?: string) => ({
  background: '#1b1b1e', color: '#f4f4f6', borderRadius: 10,
  border: status === 'suggested' ? '1px dashed #ff6359' : '1px solid #55555e',
});

export function DesignPanel({ sessionId }: { sessionId: string }) {
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const current = nodes.find((n) => n.id === selected);

  const load = (d: Design) => {
    const count: Record<string, number> = {};
    setNodes(d.nodes.map((p) => {
      const column = Math.max(columns.indexOf(p.type ?? 'service'), 0);
      count[column] = (count[column] ?? 0) + 1;
      return { id: p.id, sourcePosition: Position.Right, targetPosition: Position.Left, position: { x: p.x ?? column * 280, y: p.y ?? count[column] * 100 },
        data: { label: p.label, type: p.type, detail: p.detail, status: p.status }, style: styleFor(p.status) };
    }));
    setEdges(d.edges.map((e, i) => ({ id: `e${i}-${e.source}-${e.target}`, source: e.source, target: e.target, label: e.label })));
  };

  const toDesign = (): Design => ({
    nodes: nodes.map((n) => ({ id: n.id, label: String(n.data.label), type: n.data.type as string,
      detail: n.data.detail as string, status: n.data.status as string, x: n.position.x, y: n.position.y })),
    edges: edges.map((e) => ({ source: e.source, target: e.target, label: e.label as string })),
  });

  const run = async (message: string, work: () => Promise<void>) => {
    setBusy(true); setStatus(message);
    try { await work(); setStatus(''); }
    catch (e: any) { setStatus(e.message); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    if (sessionId) run('Loading...', async () => load(await api.design<Design>(sessionId)));
  }, [sessionId]);

  if (!sessionId) return <div className="tab-content design-tab">Start a session first.</div>;

  return (
    <div className="tab-content design-tab">
      <div className="design-bar">
        <button className="btn-primary btn-sm" disabled={busy} onClick={() => {
          if (nodes.length && !window.confirm('Replace the current chart?')) return;
          run('Reading your code...', async () => load(await api.design<Design>(sessionId, '/generate', { method: 'POST' })));
        }}>Generate from code</button>
        <button className="btn-secondary btn-sm" disabled={busy} onClick={() => setNodes((ns) => [...ns,
          { id: `n${Date.now()}`, sourcePosition: Position.Right, targetPosition: Position.Left, position: { x: 40, y: 40 }, data: { label: 'New part', status: 'suggested' }, style: styleFor('suggested') }])}>Add box</button>
        <button className="btn-secondary btn-sm" disabled={busy} onClick={() => run('Saving...', async () => {
          await api.design(sessionId, '', { method: 'PUT', body: JSON.stringify(toDesign()) });
        })}>Save</button>
        <span>{status || 'Solid: in code. Dashed: suggestion.'}</span>
      </div>
      <div className="design-canvas">
        <ReactFlow nodes={nodes} edges={edges} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange}
          onConnect={(c) => setEdges((es) => addEdge(c, es))} onNodeClick={(_, n) => setSelected(n.id)}
          onPaneClick={() => setSelected(null)} colorMode="dark" fitView>
          <Background />
          <Controls />
        </ReactFlow>
      </div>
      <div className="design-ask">
        {current && (
          <div className="design-row">
            <input aria-label="Box name" value={String(current.data.label)} onChange={(e) =>
              setNodes((ns) => ns.map((n) => n.id === current.id ? { ...n, data: { ...n.data, label: e.target.value } } : n))} />
            <span>{String(current.data.detail ?? '')}</span>
          </div>
        )}
        <form className="design-row" onSubmit={(e) => {
          e.preventDefault();
          if (!question.trim() || busy) return;
          const about = current ? `About "${current.data.label}": ` : '';
          run('Thinking...', async () => {
            const res = await api.design<{ answer: string }>(sessionId, '/ask',
              { method: 'POST', body: JSON.stringify({ question: about + question, design: toDesign() }) });
            setAnswer(res.answer);
          });
        }}>
          <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about this design" />
          <button className="btn-secondary btn-sm" disabled={busy}>Ask</button>
        </form>
        {answer && <p className="design-answer">{answer}</p>}
      </div>
    </div>
  );
}
