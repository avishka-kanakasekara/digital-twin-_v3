import React, { useState } from 'react';
import { Network, Sparkles, CheckCircle2 } from 'lucide-react';

interface KnowledgeNode {
  id: string;
  label: string;
  x: number;
  y: number;
  color: string;
  category: string;
  health: string;
  contributors: number;
  subNodes: string[];
}

const KNOWLEDGE_NODES: KnowledgeNode[] = [
  { id: 'ai-core', label: 'AI & MLOps Platform', x: 260, y: 155, color: '#3b82f6', category: 'Core Domain', health: '94%', contributors: 42, subNodes: ['PyTorch Clusters', 'Vector Databases', 'GPU Orchestration'] },
  { id: 'cloud-infra', label: 'Cloud & Kubernetes', x: 120, y: 75, color: '#06b6d4', category: 'Infrastructure', health: '91%', contributors: 38, subNodes: ['EKS Clusters', 'Terraform Modules', 'Zero-Trust Gateways'] },
  { id: 'data-mesh', label: 'Data Mesh & Telemetry', x: 400, y: 75, color: '#8b5cf6', category: 'Data Architecture', health: '88%', contributors: 29, subNodes: ['Kafka Pipelines', 'Telemetry Aggregators'] },
  { id: 'product-ux', label: 'Digital Product Systems', x: 115, y: 240, color: '#10b981', category: 'Product & Design', health: '95%', contributors: 34, subNodes: ['Design Token Engine', 'User Journey Analytics'] },
  { id: 'governance', label: 'Risk & Compliance Twin', x: 405, y: 240, color: '#f59e0b', category: 'Governance', health: '89%', contributors: 22, subNodes: ['Audit Trails', 'RBAC Policies'] },
  { id: 'talent-twin', label: 'Workforce Capability Twin', x: 260, y: 285, color: '#ec4899', category: 'Workforce', health: '96%', contributors: 65, subNodes: ['Skills Matrix', 'Career Pathways', 'Talent Mobility'] },
];

const KNOWLEDGE_LINKS = [
  { from: 'cloud-infra', to: 'ai-core' },
  { from: 'data-mesh', to: 'ai-core' },
  { from: 'ai-core', to: 'product-ux' },
  { from: 'ai-core', to: 'governance' },
  { from: 'ai-core', to: 'talent-twin' },
  { from: 'product-ux', to: 'talent-twin' },
  { from: 'governance', to: 'data-mesh' },
];

export const OrgIntelligenceGraphs: React.FC = () => {
  const [selectedNode, setSelectedNode] = useState<KnowledgeNode>(KNOWLEDGE_NODES[0]);

  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-200/90 shadow-2xs w-full text-left">
      <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-100 mb-4 gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Network size={16} />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Organization Capability Knowledge Graph</h3>
            <p className="text-[11px] text-slate-500">
              Click a domain node to inspect capability health, active specialists, and linked knowledge assets
            </p>
          </div>
        </div>
        <span className="text-[11px] font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full border border-blue-200 flex items-center gap-1">
          <Sparkles size={11} /> Live Twin Topology
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        <div className="lg:col-span-2 bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex items-center justify-center min-h-[290px]">
          <svg viewBox="0 0 520 330" className="w-full h-full max-h-[300px]">
            <defs>
              <pattern id="light-dot-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                <circle cx="10" cy="10" r="1" fill="#94a3b8" opacity="0.25" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#light-dot-grid)" />

            {KNOWLEDGE_LINKS.map((link, idx) => {
              const source = KNOWLEDGE_NODES.find(n => n.id === link.from);
              const target = KNOWLEDGE_NODES.find(n => n.id === link.to);
              if (!source || !target) return null;
              const isHighlighted = selectedNode.id === source.id || selectedNode.id === target.id;
              return (
                <line
                  key={idx}
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke={isHighlighted ? '#2563eb' : '#94a3b8'}
                  strokeWidth={isHighlighted ? 2.5 : 1.5}
                  strokeDasharray={isHighlighted ? 'none' : '4 3'}
                />
              );
            })}

            {KNOWLEDGE_NODES.map((node) => {
              const isSelected = selectedNode.id === node.id;
              return (
                <g
                  key={node.id}
                  onClick={() => setSelectedNode(node)}
                  className="cursor-pointer"
                  transform={`translate(${node.x}, ${node.y})`}
                >
                  {isSelected && (
                    <circle r="22" fill="none" stroke={node.color} strokeWidth="2" className="animate-ping opacity-40" />
                  )}
                  <circle r={isSelected ? 17 : 13} fill={node.color} stroke="#ffffff" strokeWidth={isSelected ? 3 : 2} />
                  <text
                    y={isSelected ? 29 : 25}
                    textAnchor="middle"
                    fill={isSelected ? '#0f172a' : '#334155'}
                    fontSize={isSelected ? '11px' : '10px'}
                    fontWeight="bold"
                    style={{ paintOrder: 'stroke', stroke: '#f8fafc', strokeWidth: 4, strokeLinejoin: 'round' }}
                    className="pointer-events-none select-none"
                  >
                    {node.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        <div className="p-4 rounded-xl bg-slate-50/70 border border-slate-200/80 flex flex-col justify-between gap-4">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200/80">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: selectedNode.color }} />
                <h4 className="font-bold text-slate-900 text-sm truncate">{selectedNode.label}</h4>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200 flex items-center gap-1 shrink-0">
                <CheckCircle2 size={11} /> {selectedNode.health}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Category</span>
                <span className="text-xs font-bold text-slate-800 mt-0.5 block">{selectedNode.category}</span>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Specialists</span>
                <span className="text-xs font-bold text-slate-800 mt-0.5 block">{selectedNode.contributors} Active</span>
              </div>
            </div>

            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase block mb-1.5">Key Knowledge Assets</span>
              <div className="flex flex-wrap gap-1.5">
                {selectedNode.subNodes.map((sub, idx) => (
                  <span key={idx} className="text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md">
                    {sub}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-2.5 border-t border-slate-200/80 text-[11px] text-slate-500 flex items-center justify-between">
            <span>Node ID: <strong className="text-slate-700">{selectedNode.id}</strong></span>
            <span className="font-semibold text-blue-600">Synced</span>
          </div>
        </div>
      </div>
    </div>
  );
};
