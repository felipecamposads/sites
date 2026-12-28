export default function handler(req,res){res.setHeader('Cache-Control','no-store');return res.status(410).json({error:'Diagnóstico manual desativado. Use audit_meta_connection no MCP autenticado.'})}
