import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {pbkdf2Sync} from 'node:crypto';

// Execute actual migration and application SQL, preserving D1 batch transactions
// and SQLite changes() semantics. No external databases or employee data.
export function fixture(){
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec('PRAGMA foreign_keys=ON');
 const migrations=new URL('../migrations/',import.meta.url);
 for(const file of readdirSync(migrations).filter(f=>f.endsWith('.sql')).sort())sqlite.exec(readFileSync(new URL(file,migrations),'utf8'));
 class Statement{
  constructor(sql,args=[]){this.sql=sql;this.args=args}
  bind(...args){return new Statement(this.sql,args)}
  execute(){const s=sqlite.prepare(this.sql);if(s.columns().length)return {results:s.all(...this.args),meta:{changes:0}};const result=s.run(...this.args);return {results:[],meta:{changes:Number(result.changes)}}}
  async first(){return this.execute().results[0]??null}
  async all(){return this.execute()}
  async run(){return this.execute()}
 }
 const DB={prepare:sql=>new Statement(sql),async batch(statements){sqlite.exec('BEGIN');try{const results=statements.map(s=>s.execute());sqlite.exec('COMMIT');return results}catch(e){sqlite.exec('ROLLBACK');throw e}}};
 for(const [id,role] of [['admin','admin'],['worker','employee'],['other','employee'],['super','employee']]){
  sqlite.prepare('INSERT INTO employees(id,identity_sub,display_name,email,role) VALUES(?,?,?,?,?)').run(id,'shiftstart:'+id,id,id+'@example.test',role);
  sqlite.prepare('INSERT INTO assignments(employee_id,worksite_id) SELECT ?,id FROM worksites').run(id);
 }
 sqlite.exec("INSERT INTO worksites(id,name,latitude,longitude,geofence_enabled) VALUES('site','Example worksite',0,0,0); INSERT INTO assignments SELECT id,'site' FROM employees; INSERT INTO supervisor_roles(employee_id,granted_by) VALUES('super','admin'); INSERT INTO supervisor_assignments VALUES('super','worker');");
 sqlite.exec("INSERT INTO company_owners(employee_id) VALUES('admin')");
 const salt='1234567890abcdef1234567890abcdef';
 const password='Fictional-test-password';
 sqlite.prepare('INSERT INTO clock_password_accounts(username,employee_id,salt,password_hash,iterations) VALUES(?,?,?,?,?)').run('worker','worker',salt,pbkdf2Sync(password,Buffer.from(salt,'hex'),100000,32,'sha256').toString('hex'),100000);
 const env={DB,APP_ENV:'preview',ADP_MODE:'simulated',CLOCK_AUTH_MODE:'password',CLOCK_TESTING_ENABLED:'true',EMAIL_ENABLED:'false'};
 return {DB,sqlite,env,password,actor:id=>sqlite.prepare('SELECT * FROM employees WHERE id=?').get(id),close:()=>sqlite.close()};
}
