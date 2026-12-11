<x-layouts.app title="Product Master - Admin Panel Web">
    @php
        $usedCodes = $products->getCollection()->map(fn($p) => $p->resolvedProductCode())->values()->all();
        $defaultNextCode = $nextProductCode ?? \App\Models\Product::generateUniqueProductCode();
    @endphp
    <div x-data="{ 
        showModal: false, 
        editMode: false,
        modalTitle: 'Add New Product',
        actionUrl: '{{ route('products.store') }}',
        prodId: null,
        categoryId: '{{ $categories->first()->id ?? '' }}',
        subCategoryId: '{{ $subCategories->first()->id ?? '' }}',
        productCode: '{{ $defaultNextCode }}',
        existingCodes: @js($usedCodes),
        codeCounter: {{ (int) \App\Models\Product::query()->max('id') + 1 }},
        name: '',
        designNumber: '',
        barcode: '',
        displayOrder: 1,
        status: true,
        keepOriginal: false,
        orientation: 'vertical',
        colors: [''],
        existingImages: [],
        selectedFiles: [],
        replaceNewIndex: null,
        replaceExistingIndex: null,
        imageMutated: false,
        sizes: [{ size: 'M', rate: 450 }, { size: 'L', rate: 470 }, { size: 'XL', rate: 490 }],

        generateNextCode() {
            let n = this.codeCounter;
            while (n < 999999) {
                const candidate = 'PRD-' + String(n).padStart(4, '0');
                if (!this.existingCodes.includes(candidate)) {
                    this.codeCounter = n + 1;
                    return candidate;
                }
                n++;
            }
            return 'PRD-' + Math.floor(1000 + Math.random() * 9000);
        },

        resetSelectedFiles() {
            this.selectedFiles.forEach((item) => {
                if (item && item.url) URL.revokeObjectURL(item.url);
            });
            this.selectedFiles = [];
            this.replaceNewIndex = null;
            this.replaceExistingIndex = null;
            if (this.$refs.newImagesInput) {
                this.$refs.newImagesInput.value = '';
            }
            if (this.$refs.replaceFileInput) {
                this.$refs.replaceFileInput.value = '';
            }
        },

        syncFileInput() {
            if (!this.$refs.newImagesInput) return;
            const dt = new DataTransfer();
            this.selectedFiles.forEach((item) => {
                if (item && item.file) dt.items.add(item.file);
            });
            this.$refs.newImagesInput.files = dt.files;
        },

        handleNewFilesChange(e) {
            const files = Array.from(e.target.files || []);
            if (!files.length) return;
            const added = files.map((file) => ({
                file,
                url: URL.createObjectURL(file),
                name: file.name,
                previewFailed: false,
            }));
            this.selectedFiles = [...this.selectedFiles, ...added];
            this.syncFileInput();
        },

        removeNewImage(idx) {
            const removed = this.selectedFiles[idx];
            if (removed && removed.url) URL.revokeObjectURL(removed.url);
            this.selectedFiles = this.selectedFiles.filter((_, i) => i !== idx);
            this.syncFileInput();
        },

        editNewImage(idx) {
            this.replaceNewIndex = idx;
            this.replaceExistingIndex = null;
            if (this.$refs.replaceFileInput) {
                this.$refs.replaceFileInput.value = '';
                this.$refs.replaceFileInput.click();
            }
        },

        editExistingImage(idx) {
            this.replaceExistingIndex = idx;
            this.replaceNewIndex = null;
            if (this.$refs.replaceFileInput) {
                this.$refs.replaceFileInput.value = '';
                this.$refs.replaceFileInput.click();
            }
        },

        async handleReplaceFileChange(e) {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            if (this.replaceNewIndex !== null) {
                const idx = this.replaceNewIndex;
                const old = this.selectedFiles[idx];
                if (old && old.url) URL.revokeObjectURL(old.url);
                const updated = {
                    file,
                    url: URL.createObjectURL(file),
                    name: file.name,
                    previewFailed: false,
                };
                this.selectedFiles = this.selectedFiles.map((it, i) => (i === idx ? updated : it));
                this.replaceNewIndex = null;
                this.syncFileInput();
                return;
            }
            if (this.replaceExistingIndex !== null && this.prodId) {
                const idx = this.replaceExistingIndex;
                const existing = this.existingImages[idx];
                this.replaceExistingIndex = null;
                if (!existing || !existing.id) return;
                const formData = new FormData();
                formData.append('image', file);
                const csrf = document.querySelector('meta[name="csrf-token"]')?.content || '';
                try {
                    const res = await fetch('{{ url('products') }}/' + this.prodId + '/images/' + existing.id + '/replace', {
                        method: 'POST',
                        headers: { 'X-CSRF-TOKEN': csrf, 'Accept': 'application/json' },
                        body: formData,
                        credentials: 'same-origin'
                    });
                    const data = await res.json();
                    if (res.ok && data.url) {
                        const sep = data.url.includes('?') ? '&' : '?';
                        this.existingImages = this.existingImages.map((it, i) =>
                            i === idx ? { ...it, url: data.url + sep + 't=' + Date.now() } : it
                        );
                        this.imageMutated = true;
                    } else {
                        alert(data.message || 'Could not update image.');
                    }
                } catch (err) {
                    alert('Could not update image.');
                }
            }
        },

        async deleteExistingImage(idx) {
            const existing = this.existingImages[idx];
            if (!existing || !existing.id || !this.prodId) return;
            if (!confirm('Delete this image?')) return;
            const csrf = document.querySelector('meta[name="csrf-token"]')?.content || '';
            try {
                const res = await fetch('{{ url('products') }}/' + this.prodId + '/images/' + existing.id, {
                    method: 'DELETE',
                    headers: { 'X-CSRF-TOKEN': csrf, 'Accept': 'application/json' },
                    credentials: 'same-origin'
                });
                if (res.ok) {
                    this.existingImages = this.existingImages.filter((_, i) => i !== idx);
                    this.imageMutated = true;
                } else {
                    alert('Could not delete image.');
                }
            } catch (err) {
                alert('Could not delete image.');
            }
        },

        closeModal() {
            this.showModal = false;
            this.resetSelectedFiles();
            if (this.imageMutated) {
                this.imageMutated = false;
                window.location.reload();
            }
        },

        openCreateModal() {
            this.editMode = false;
            this.modalTitle = 'Add New Product';
            this.actionUrl = '{{ route('products.store') }}';
            this.prodId = null;
            this.productCode = this.generateNextCode();
            this.name = '';
            this.designNumber = '';
            this.barcode = '';
            this.displayOrder = 1;
            this.status = true;
            this.keepOriginal = false;
            this.orientation = 'vertical';
            this.colors = [''];
            this.existingImages = [];
            this.imageMutated = false;
            this.resetSelectedFiles();
            this.sizes = [{ size: 'M', rate: 450 }, { size: 'L', rate: 470 }, { size: 'XL', rate: 490 }];
            this.showModal = true;
        },

        openEditModal(p, resolvedCode, parsedColors, imgObjects) {
            this.editMode = true;
            this.modalTitle = 'Edit Product';
            this.actionUrl = '{{ url('products') }}/' + p.id;
            this.prodId = p.id;
            this.categoryId = p.category_id;
            this.subCategoryId = p.sub_category_id;
            this.productCode = resolvedCode || p.product_code || ('PRD-' + String(p.id).padStart(4, '0'));
            this.name = p.name;
            this.designNumber = p.design_number || '';
            this.barcode = p.barcode || '';
            this.displayOrder = p.display_order || 1;
            this.status = Boolean(p.status);
            this.keepOriginal = Boolean(p.keep_original);
            this.orientation = p.orientation || 'vertical';
            this.colors = (parsedColors && parsedColors.length) ? [...parsedColors] : (p.colour ? p.colour.split(',').map(c => c.trim()).filter(Boolean) : ['']);
            if (!this.colors.length) this.colors = [''];
            this.existingImages = Array.isArray(imgObjects) ? imgObjects : [];
            this.imageMutated = false;
            this.resetSelectedFiles();
            this.sizes = p.sizes && p.sizes.length ? p.sizes.map(s => ({ size: s.size, rate: s.rate })) : [{ size: 'M', rate: 450 }];
            this.showModal = true;
        },

        addColorRow() {
            this.colors.push('');
        },

        removeColorRow(idx) {
            if (this.colors.length > 1) {
                this.colors.splice(idx, 1);
            } else {
                this.colors = [''];
            }
        },

        addSizeRow() {
            this.sizes.push({ size: '', rate: '' });
        },

        removeSizeRow(idx) {
            if (this.sizes.length > 1) {
                this.sizes.splice(idx, 1);
            }
        }
    }">

        <!-- Header Section -->
        <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
            <div>
                <h1 class="text-2xl lg:text-3xl font-bold text-slate-900 tracking-tight">Product Master</h1>
                <p class="text-slate-500 text-sm mt-1">Maintain complete product information, unique product codes, design numbers, available colors, sizes, rates, and catalog images.</p>
            </div>
            <div>
                <button @click="openCreateModal()" class="bg-[#00A86B] hover:bg-[#00915c] text-white font-semibold px-5 py-2.5 rounded-xl shadow-sm hover:shadow transition flex items-center gap-2 text-sm">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M12 4v16m8-8H4"></path></svg>
                     Add New Product
                </button>
            </div>
        </div>

        <!-- Filter & Search Bar -->
        <div class="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm mb-6">
            <form method="GET" action="{{ route('products.index') }}" class="flex flex-col lg:flex-row items-center justify-between gap-4">
                <div class="relative flex-1 w-full">
                    <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                        <svg class="w-4 h-4 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"></path></svg>
                    </div>
                    <input type="text" name="q" value="{{ $q }}" placeholder="Search by product name, product code, design no, barcode..." class="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition">
                </div>

                <div class="flex items-center gap-3 w-full lg:w-auto justify-end flex-wrap">
                    <select name="category_id" class="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-700 focus:outline-none focus:border-emerald-500 transition max-w-[160px]">
                        <option value="">All Categories</option>
                        @foreach($categories as $cat)
                            <option value="{{ $cat->id }}" {{ (string)$categoryId === (string)$cat->id ? 'selected' : '' }}>{{ $cat->name }}</option>
                        @endforeach
                    </select>

                    <select name="sub_category_id" class="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-700 focus:outline-none focus:border-emerald-500 transition max-w-[160px]">
                        <option value="">All Sub-Categories</option>
                        @foreach($subCategories as $sub)
                            <option value="{{ $sub->id }}" {{ (string)$subCategoryId === (string)$sub->id ? 'selected' : '' }}>{{ $sub->name }}</option>
                        @endforeach
                    </select>

                    <select name="status" class="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-700 focus:outline-none focus:border-emerald-500 transition">
                        <option value="">All Status</option>
                        <option value="1" {{ $status === '1' ? 'selected' : '' }}>Active</option>
                        <option value="0" {{ $status === '0' ? 'selected' : '' }}>Inactive</option>
                    </select>

                    <select name="per_page" class="bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-700 focus:outline-none focus:border-emerald-500 transition">
                        <option value="10" {{ $perPage == 10 ? 'selected' : '' }}>10 / page</option>
                        <option value="25" {{ $perPage == 25 ? 'selected' : '' }}>25 / page</option>
                        <option value="50" {{ $perPage == 50 ? 'selected' : '' }}>50 / page</option>
                    </select>

                    <button type="submit" class="bg-[#0F172A] hover:bg-slate-800 text-white font-medium px-5 py-2 rounded-xl text-sm transition shadow-sm">
                        Filter
                    </button>
                </div>
            </form>
        </div>

        <!-- Table Section -->
        <div class="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse text-sm">
                    <thead>
                        <tr class="bg-slate-50/80 border-b border-slate-200/80 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
                            <th class="px-5 py-4 w-12 text-center">#</th>
                            <th class="px-5 py-4">Thumbnail</th>
                            <th class="px-5 py-4">Product Code</th>
                            <th class="px-5 py-4">Product Name</th>
                            <th class="px-5 py-4">Design No.</th>
                            <th class="px-5 py-4">Barcode</th>
                            <th class="px-5 py-4">Category / Sub-Category</th>
                            <th class="px-5 py-4">Available Colors</th>
                            <th class="px-5 py-4">Sizes & Rates</th>
                            <th class="px-5 py-4 text-center">Original</th>
                            <th class="px-5 py-4">Status</th>
                            <th class="px-5 py-4 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 text-slate-700">
                        @forelse($products as $index => $product)
                            @php
                                $allImages = $product->images ?? collect();
                                $allImageUrls = $allImages->map(fn($im) => \App\Support\MediaStorage::url($im->displayPath()))->values()->all();
                                $allImageObjects = $allImages->map(fn($im) => [
                                    'id' => $im->id,
                                    'url' => \App\Support\MediaStorage::url($im->displayPath()),
                                ])->values()->all();
                                $pCode = $product->resolvedProductCode();
                                $colorsList = $product->colorsList();
                            @endphp
                            <tr class="hover:bg-slate-50/50 transition">
                                <td class="px-5 py-4 text-center font-medium text-slate-400">
                                    {{ $products->firstItem() + $index }}
                                </td>
                                <td class="px-5 py-4">
                                    @if(count($allImageUrls) > 0)
                                        <div class="flex items-center gap-1.5 flex-wrap max-w-[140px]">
                                            @foreach($allImageUrls as $imgIdx => $u)
                                                <img src="{{ $u }}" alt="{{ $product->name }}" class="{{ $imgIdx === 0 ? 'w-12 h-14' : 'w-9 h-11' }} rounded-xl object-cover border border-slate-200 shadow-sm">
                                            @endforeach
                                            @if(count($allImageUrls) > 1)
                                                <span class="inline-flex items-center px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                                    {{ count($allImageUrls) }} imgs
                                                </span>
                                            @endif
                                        </div>
                                    @else
                                        <div class="w-12 h-14 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-400 font-bold text-xs">
                                            NO IMG
                                        </div>
                                    @endif
                                </td>
                                <td class="px-5 py-4">
                                    <span class="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-mono text-xs font-bold">
                                        {{ $pCode }}
                                    </span>
                                </td>
                                <td class="px-5 py-4">
                                    <div class="font-bold text-slate-900 text-base">{{ $product->name }}</div>
                                    <div class="text-slate-400 text-xs mt-0.5 capitalize">{{ $product->orientation }} Orientation</div>
                                </td>
                                <td class="px-5 py-4 font-mono font-semibold text-slate-800">
                                    {{ $product->design_number ?: '-' }}
                                </td>
                                <td class="px-5 py-4 font-mono text-xs text-slate-500">
                                    {{ $product->barcode ?: '-' }}
                                </td>
                                <td class="px-5 py-4">
                                    <div class="font-medium text-slate-900">{{ $product->category->name ?? '-' }}</div>
                                    <div class="text-emerald-600 text-xs font-semibold mt-0.5">{{ $product->subCategory->name ?? '-' }}</div>
                                </td>
                                <td class="px-5 py-4">
                                    <div class="flex flex-wrap gap-1 max-w-[180px]">
                                        @forelse($colorsList as $col)
                                            <span class="inline-flex items-center bg-amber-50 border border-amber-200 text-amber-900 px-2 py-0.5 rounded text-xs font-semibold">
                                                {{ $col }}
                                            </span>
                                        @empty
                                            <span class="text-slate-400 text-xs">-</span>
                                        @endforelse
                                    </div>
                                </td>
                                <td class="px-5 py-4">
                                    <div class="flex flex-wrap gap-1 max-w-[200px]">
                                        @forelse($product->sizes as $sz)
                                            <span class="inline-flex items-center gap-1 bg-slate-100 border border-slate-200 text-slate-700 px-2 py-0.5 rounded text-xs font-medium">
                                                <span class="font-bold">{{ $sz->size }}:</span> ₹{{ number_format($sz->rate, 0) }}
                                            </span>
                                        @empty
                                            <span class="text-slate-400 text-xs">-</span>
                                        @endforelse
                                    </div>
                                </td>
                                <td class="px-5 py-4 text-center">
                                    <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold {{ $product->keep_original ? 'bg-indigo-50 text-indigo-700 border border-indigo-200' : 'bg-slate-100 text-slate-600' }}">
                                        {{ $product->keep_original ? 'Yes' : 'No' }}
                                    </span>
                                </td>
                                <td class="px-5 py-4">
                                    <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold {{ $product->status ? 'bg-emerald-100/90 text-emerald-800' : 'bg-rose-100/90 text-rose-800' }}">
                                        <span class="w-1.5 h-1.5 rounded-full {{ $product->status ? 'bg-emerald-600' : 'bg-rose-600' }}"></span>
                                        {{ $product->status ? 'Active' : 'Inactive' }}
                                    </span>
                                </td>
                                <td class="px-5 py-4 text-right">
                                    <div class="flex items-center justify-end space-x-2">
                                        <button type="button" @click='openEditModal(@json($product), @json($pCode), @json($colorsList), @json($allImageObjects))' class="p-2 text-slate-500 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition" title="Edit Product">
                                            <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                                        </button>
                                        <form method="POST" action="{{ route('products.destroy', $product) }}" onsubmit="return confirm('Are you sure you want to delete this product?')" class="inline-block">
                                            @csrf
                                            @method('DELETE')
                                            <button type="submit" class="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition" title="Delete Product">
                                                <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                            </button>
                                        </form>
                                    </div>
                                </td>
                            </tr>
                        @empty
                            <tr>
                                <td colspan="12" class="px-6 py-12 text-center text-slate-400">
                                    No products found. Click <strong>+ Add New Product</strong> to create one.
                                </td>
                            </tr>
                        @endforelse
                    </tbody>
                </table>
            </div>

            @if($products->hasPages())
                <div class="px-6 py-4 border-t border-slate-100 bg-slate-50/50">
                    {{ $products->links() }}
                </div>
            @endif
        </div>

        <!-- Add/Edit Product Modal Popup -->
        <div x-show="showModal" class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto" x-cloak x-transition>
            <div @click.outside="closeModal()" class="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 border border-slate-100 relative my-8 max-h-[92vh] overflow-y-auto">
                <div class="flex items-center justify-between border-b border-slate-100 pb-4 mb-4">
                    <h3 class="text-lg font-bold text-slate-900" x-text="modalTitle"></h3>
                    <button type="button" @click.prevent="closeModal()" class="text-slate-400 hover:text-slate-600 p-1 rounded-lg">
                        <svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path></svg>
                    </button>
                </div>

                <form :action="actionUrl" method="POST" enctype="multipart/form-data" class="space-y-4">
                    @csrf
                    <template x-if="editMode">
                        <input type="hidden" name="_method" value="PUT">
                    </template>

                    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Category <span class="text-rose-500">*</span></label>
                            <select name="category_id" x-model="categoryId" required class="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition">
                                @foreach($categories as $cat)
                                    <option value="{{ $cat->id }}">{{ $cat->name }}</option>
                                @endforeach
                            </select>
                        </div>

                        <div>
                            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Sub-Category <span class="text-rose-500">*</span></label>
                            <select name="sub_category_id" x-model="subCategoryId" required class="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition">
                                @foreach($subCategories as $sub)
                                    <option value="{{ $sub->id }}">{{ $sub->name }} ({{ $sub->category->name ?? '' }})</option>
                                @endforeach
                            </select>
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <div class="flex items-center justify-between mb-1">
                                <label class="block text-xs font-semibold text-slate-700 uppercase">Product Code (Auto)</label>
                                <button type="button" @click="productCode = generateNextCode()" class="text-[11px] font-semibold text-emerald-600 hover:text-emerald-700">Regenerate</button>
                            </div>
                            <input type="text" name="product_code" x-model="productCode" readonly class="w-full px-4 py-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl text-sm font-mono font-bold text-emerald-800 focus:outline-none">
                        </div>

                        <div class="md:col-span-2">
                            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Product Name <span class="text-rose-500">*</span></label>
                            <input type="text" name="name" x-model="name" required placeholder="e.g. Traffic Shorts" class="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition">
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Design Number</label>
                            <input type="text" name="design_number" x-model="designNumber" placeholder="e.g. 92093" class="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition">
                        </div>

                        <div>
                            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Barcode</label>
                            <input type="text" name="barcode" x-model="barcode" placeholder="e.g. 890123456" class="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition">
                        </div>

                        <div>
                            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Display Order</label>
                            <input type="number" name="display_order" x-model="displayOrder" min="1" class="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition">
                        </div>
                    </div>

                    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 p-3 bg-slate-50 border border-slate-200/80 rounded-xl">
                        <div>
                            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Keep As Original</label>
                            <select name="keep_original" x-model="keepOriginal" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm">
                                <option :value="false">No (Process Background)</option>
                                <option :value="true">Yes (Keep Original Image)</option>
                            </select>
                        </div>

                        <div>
                            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Orientation</label>
                            <select name="orientation" x-model="orientation" class="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm">
                                <option value="vertical">Vertical</option>
                                <option value="horizontal">Horizontal</option>
                            </select>
                        </div>

                        <div>
                            <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Status</label>
                            <label class="flex items-center gap-2 cursor-pointer mt-2">
                                <input type="checkbox" name="status" value="1" :checked="status" x-model="status" class="w-5 h-5 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300">
                                <span class="text-sm font-medium text-slate-700" x-text="status ? 'Active' : 'Inactive'"></span>
                            </label>
                        </div>
                    </div>

                    <!-- Available Colors section (multiple colors for one shirt/product) -->
                    <div>
                        <div class="flex items-center justify-between mb-2">
                            <label class="block text-xs font-semibold text-slate-700 uppercase">Available Colors</label>
                            <button type="button" @click="addColorRow()" class="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1">
                                + Add More Color
                            </button>
                        </div>
                        <div class="space-y-2">
                            <template x-for="(col, cIdx) in colors" :key="cIdx">
                                <div class="flex items-center gap-2">
                                    <input type="text" :name="'colors['+cIdx+']'" x-model="colors[cIdx]" placeholder="Color (e.g. Mint Green, Navy Blue, White)" class="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                    <button type="button" @click="removeColorRow(cIdx)" class="p-2 text-rose-500 hover:bg-rose-50 rounded-lg">
                                        &times;
                                    </button>
                                </div>
                            </template>
                        </div>
                    </div>

                    <!-- Size & Rate Combinations section -->
                    <div>
                        <div class="flex items-center justify-between mb-2">
                            <label class="block text-xs font-semibold text-slate-700 uppercase">Sizes & Rates</label>
                            <button type="button" @click="addSizeRow()" class="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1">
                                + Add More Size
                            </button>
                        </div>
                        <div class="space-y-2">
                            <template x-for="(sz, idx) in sizes" :key="idx">
                                <div class="flex items-center gap-2">
                                    <input type="text" :name="'sizes['+idx+'][size]'" x-model="sz.size" placeholder="Size (e.g. M, L, XL)" class="w-1/2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                    <input type="number" :name="'sizes['+idx+'][rate]'" x-model="sz.rate" step="0.01" placeholder="Rate (₹)" class="w-1/2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm">
                                    <button type="button" @click="removeSizeRow(idx)" class="p-2 text-rose-500 hover:bg-rose-50 rounded-lg">
                                        &times;
                                    </button>
                                </div>
                            </template>
                        </div>
                    </div>

                    <div>
                        <label class="block text-xs font-semibold text-slate-700 uppercase mb-1">Upload Product Images (Multiple Allowed)</label>
                        <input type="file" x-ref="replaceFileInput" accept="image/*" class="hidden" @change="handleReplaceFileChange($event)">
                        <input type="file" x-ref="newImagesInput" name="images[]" multiple accept="image/*" @change="handleNewFilesChange($event)" class="w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 transition">

                        <template x-if="selectedFiles.length > 0">
                            <div class="mt-3">
                                <p class="text-xs font-semibold text-emerald-700 uppercase mb-2">Selected Images (<span x-text="selectedFiles.length"></span>)</p>
                                <div class="flex flex-wrap gap-3">
                                    <template x-for="(item, sIdx) in selectedFiles" :key="sIdx + '-' + item.name">
                                        <div class="w-24 rounded-xl border border-slate-200 bg-slate-50 p-1.5 shadow-sm flex flex-col">
                                            <div class="w-full h-24 rounded-lg overflow-hidden bg-white border border-slate-100 flex items-center justify-center">
                                                <template x-if="!item.previewFailed">
                                                    <img :src="item.url" :alt="item.name" x-on:error="item.previewFailed = true" class="w-full h-full object-cover">
                                                </template>
                                                <template x-if="item.previewFailed">
                                                    <span class="text-[10px] font-bold text-slate-400 px-1 text-center break-all" x-text="item.name"></span>
                                                </template>
                                            </div>
                                            <p class="text-[10px] text-slate-600 truncate mt-1 px-0.5" x-text="item.name"></p>
                                            <div class="flex items-center justify-center gap-2 mt-1.5 pt-1 border-t border-slate-200/80">
                                                <button type="button" @click="editNewImage(sIdx)" title="Edit / Replace Image" aria-label="Edit image" class="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition">
                                                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                                                </button>
                                                <button type="button" @click="removeNewImage(sIdx)" title="Delete Image" aria-label="Delete image" class="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 transition">
                                                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                                </button>
                                            </div>
                                        </div>
                                    </template>
                                </div>
                            </div>
                        </template>

                        <template x-if="existingImages.length > 0">
                            <div class="mt-3">
                                <p class="text-xs font-semibold text-slate-500 uppercase mb-2">Linked Product Images (<span x-text="existingImages.length"></span>)</p>
                                <div class="flex flex-wrap gap-3">
                                    <template x-for="(imgObj, iIdx) in existingImages" :key="imgObj.id || iIdx">
                                        <div class="w-24 rounded-xl border border-slate-200 bg-slate-50 p-1.5 shadow-sm flex flex-col">
                                            <img :src="imgObj.url" class="w-full h-24 rounded-lg object-cover border border-slate-100 bg-white">
                                            <div class="flex items-center justify-center gap-2 mt-1.5 pt-1 border-t border-slate-200/80">
                                                <button type="button" @click="editExistingImage(iIdx)" title="Edit / Replace Image" aria-label="Edit image" class="p-1.5 rounded-lg bg-amber-50 text-amber-700 hover:bg-amber-100 border border-amber-200 transition">
                                                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"></path></svg>
                                                </button>
                                                <button type="button" @click="deleteExistingImage(iIdx)" title="Delete Image" aria-label="Delete image" class="p-1.5 rounded-lg bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 transition">
                                                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"></path></svg>
                                                </button>
                                            </div>
                                        </div>
                                    </template>
                                </div>
                            </div>
                        </template>
                    </div>

                    <div class="flex items-center justify-end space-x-3 pt-4 border-t border-slate-100">
                        <button type="button" @click="closeModal()" class="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-600 font-medium text-sm hover:bg-slate-50 transition">
                            Cancel
                        </button>
                        <button type="submit" class="px-6 py-2.5 rounded-xl bg-[#00A86B] hover:bg-[#00915c] text-white font-semibold text-sm shadow-sm transition">
                            Save Product
                        </button>
                    </div>
                </form>
            </div>
        </div>

    </div>
</x-layouts.app>
