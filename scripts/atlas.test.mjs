import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memories, located, positions } from '../public/js/atlas.js';

test('recent records stay per diner and visit, including identical names', () => {
    const visit = {uid:'a', name:'Corner', user_rating:3, address:'A', notes:'garden', order_items:['Lemon pie']};
    const other = {...visit,address:'B', user_rating:2, tags:['brunch']};
    const saved = {...visit,status:'wishlist'};
    const rows = [visit, other, saved, {...visit,uid:'b'}, {...visit,status:'dismissed'}, {...visit,status:'recommended'}];
    assert.deepEqual(memories(rows, 'a','all',''), [visit,other,saved]);
    assert.deepEqual(memories(rows, 'a','love','Pie GARDEN'), [visit]);
    assert.deepEqual(memories(rows, 'a','saved',''), [saved]);
    assert.deepEqual(memories(rows, 'a','all','BRUNCH'), [other]);
    assert.deepEqual(memories(rows, null,'all',''), []);
});
test('single and coincident records center, zero is valid and unknowns stay unplotted', () => {
    const zero = {lat:0,lng:0};
    const unknown = [{lat:0,lng:null},{lat:91,lng:0},{lat:0,lng:181},{lat:'0',lng:0}];
    assert.equal(unknown.some(located),false);
    assert.deepEqual(positions(unknown,100,50),[]);
    assert.deepEqual(positions([zero,...unknown,zero],100,50),[{index:0,x:50,y:25},{index:5,x:50,y:25}]);
    assert.deepEqual(positions([{lat:12.3,lng:21.2}],100,50),[{index:0,x:50,y:25}]);
});
test('north and east, including through the antimeridian, stay in bounds', () => {
    const [a,b] = positions([{lat:1,lng:179},{lat:-1,lng:-179}],100,50);
    assert.deepEqual([a.x,a.y,b.x,b.y],[25,0,75,50]);
    assert.deepEqual(positions([{lat:0,lng:0},{lat:0,lng:1}],100,50).map(p=>p.x),[0,100]);
});
