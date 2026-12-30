const u = id => `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=900&q=80`
export const HERO = u('1441986300917-64674bd600d8')
export const CATEGORIES = ['Apparel','Accessories','Desk','Drinkware']
const apparel = { sizes:['S','M','L','XL'] }
// name, category, price, original, stock, image, options
export const products = [
 ['Everyday Tee','Apparel',999,1299,40,'1521572163474-6864f9cf17ab',{...apparel,colors:['White','Black']}],
 ['Studio Hoodie','Apparel',2499,null,18,'1556821840-3a63f95609a7',{...apparel,colors:['Charcoal','Stone']}],
 ['Black Box Tee','Apparel',1099,null,4,'1583743814966-8936f5b7be1a',apparel],
 ['Off-Duty Hoodie','Apparel',2299,2799,0,'1620799140408-edc6dcb6d633',apparel],
 ['Field Cap','Accessories',799,null,25,'1588850561407-ed78c282e89b',{colors:['Black','Sand']}],
 ['Canvas Tote','Accessories',699,899,32,'1544816155-12df9643f363'],
 ['Commute Backpack','Accessories',3499,null,7,'1553062407-98eeb64c6a62'],
 ['Edit Headphones','Desk',4999,5999,3,'1505740420928-5e560c06d30e'],
 ['Idea Notebook','Desk',499,null,60,'1531346878377-a5be20888e57'],
 ['Morning Mug','Drinkware',599,null,22,'1514228742587-6b1558fcca3d'],
 ['Steel Bottle','Drinkware',1199,1499,14,'1602143407151-7111542de6e8'],
].map(([name,category,price,original,stock,img,o={}],i)=>({id:String(i+1),name,category,price,original,stock,image:u(img),sizes:o.sizes||[],colors:o.colors||[],status:'Published',created:i,
 description:`${name} from the Che10 Studio collection. Made in small batches with durable materials and a quiet, unbranded look that works every day.`}))
const people=[['Aarav Sharma','Pune','Maharashtra','411001'],['Diya Nair','Kochi','Kerala','682001'],['Kabir Singh','Jaipur','Rajasthan','302001'],['Meera Iyer','Chennai','Tamil Nadu','600004'],['Rohan Das','Kolkata','West Bengal','700019'],['Sana Khan','Delhi','Delhi','110016']]
export const orders = people.map(([name,city,state,pin],i)=>{const p=products[(i*3)%11];const qty=1+i%2;const shipping=p.price*qty>=1999?0:99
 return {id:`CH-${1042-i}`,date:new Date(Date.now()-i*864e5).toISOString(),customer:{name,phone:'98765 4321'+i,email:'',address:`${12+i}, Lake View Road`,city,state,pin},
 items:[{id:p.id,name:p.name,price:p.price,qty,size:p.sizes[1]||'',color:p.colors[0]||''}],shipping,total:p.price*qty+shipping,method:i%2?'Cash on Delivery':'Online',
 payment:i%2?(i===5?'Paid':'Unpaid'):(i===4?'Refunded':'Paid'),status:['New','Confirmed','Shipped','Delivered','Cancelled','Delivered'][i]}})
