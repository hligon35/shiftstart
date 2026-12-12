export const PERMISSIONS=Object.freeze(['manage_company_settings','manage_payroll_settings','approve_payroll_policy','manage_permissions']);
export async function companyPermissions(db,actor){
 const owner=Boolean(await db.prepare('SELECT employee_id FROM company_owners WHERE employee_id=?').bind(actor.id).first());
 if(owner)return {owner:true,permissions:[...PERMISSIONS]};
 const row=await db.prepare('SELECT permissions_json FROM company_permission_assignments WHERE employee_id=?').bind(actor.id).first();
 let permissions=[];
 try{const values=JSON.parse(row?.permissions_json||'[]');if(Array.isArray(values))permissions=values.filter(p=>PERMISSIONS.includes(p))}catch{}
 return {owner:false,permissions};
}
export const hasPermission=(access,name)=>access.permissions.includes(name);
