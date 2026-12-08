export default function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 return res.status(410).json({message:'Actualizá la página. El acceso se administra ahora directamente en Instituto JLOPEZ.'});
}
