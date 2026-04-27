// IdeaLab Inventory - Client Logic
class IdeaLabApp {
    constructor() {
        this.currentRole = null;
        this.selectedEquipment = [];
        this.init();
    }

    init() {
        this.bindEvents();
        this.checkSession();
    }

    bindEvents() {
        $('#loginForm').on('submit', (e) => this.handleLogin(e));
        $('#logoutBtn').on('click', () => this.logout());
        $('#submitRequest').on('click', () => this.submitRequest());
        $('#searchEq').on('input', debounce(() => this.loadEquipment(), 300));
        $('#addEquip').on('click', () => this.addEquipment());
        $(document).on('click', '[data-eq-id]', (e) => this.toggleSelect(e));
        $(document).on('click', '#approveBtn', () => this.handleReview('mentor_approved'));
        $(document).on('click', '#rejectBtn', () => this.handleReview('rejected'));
        $('#requestModal').on('shown.bs.modal', () => this.validateGroup());
    }

    async checkSession() {
        try {
            const res = await fetch('idea.php?action=requests_list', {credentials: 'same-origin'});
            const data = await res.json();
            if (data.success || data.role) {
                this.currentRole = data.role || sessionStorage.getItem('role');
                this.showDashboard(this.currentRole);
                this.loadStatus();
                if (this.currentRole === 'student') this.loadEquipment();
            }
        } catch {}
    }

    showDashboard(role) {
        $('#login-container, #navbar').addClass('d-none');
        $('#dashboard').removeClass('d-none');
        $('#navbar').removeClass('d-none');
        $('#userInfo').text(`Welcome, ${sessionStorage.getItem('username') || 'User'}`);
        $(`#${role}-section`).show();
        if (role === 'admin') {
            this.loadAdminData();
        } else if (role === 'mentor') {
            this.loadRequests('mentor');
        }
    }

    async handleLogin(e) {
        e.preventDefault();
        const formData = new FormData(e.target);
        formData.append('action', 'login');
        const res = await fetch('idea.php', {method: 'POST', body: formData});
        const data = await res.json();
        if (data.success) {
            sessionStorage.setItem('role', data.role);
            sessionStorage.setItem('username', formData.get('username'));
            this.showDashboard(data.role);
            this.loadStatus();
        } else {
            alert(data.error);
        }
    }

    async loadEquipment(search = '', category = '') {
        const url = new URL('idea.php?action=equipment_list');
        if (search) url.searchParams.set('search', search);
        if (category) url.searchParams.set('category', category);
        const res = await fetch(url);
        const equipment = await res.json();
        const html = equipment.map(eq => `
            <div class="col-md-6 col-lg-4 mb-3">
                <div class="card equipment-card h-100">
                    <div class="card-body">
                        <h6>${eq.name}</h6>
                        <small class="text-muted">${eq.category}</small>
                        <div class="mt-2">
                            <span class="badge bg-info">Total: ${eq.total_qty}</span>
                            <span class="badge bg-success ms-1">Avail: ${eq.available_qty}</span>
                        </div>
                        <button class="btn btn-sm btn-outline-primary mt-2 w-100" data-eq-id="${eq.id}">
                            ${this.selectedEquipment.some(e => e.id == eq.id) ? 'Remove' : 'Select'}
                        </button>
                    </div>
                </div>
            </div>
        `).join('');
        $('#equipmentList').html(html);
        this.updateSelected();
    }

    toggleSelect(e) {
        const id = parseInt($(e.target).data('eq-id'));
        const idx = this.selectedEquipment.findIndex(e => e.id === id);
        if (idx > -1) {
            this.selectedEquipment.splice(idx, 1);
        } else {
            this.selectedEquipment.push({id, qty: 1});
        }
        $(e.target).text($(e.target).text().includes('Remove') ? 'Select' : 'Remove');
        this.updateSelected();
    }

    updateSelected() {
        const html = this.selectedEquipment.map((eq, i) => 
            `<li>${eq.id} <input type="number" class="form-control form-control-sm d-inline w-auto" style="width:60px" value="${eq.qty}" onchange="app.selectedEquipment[${i}].qty=this.value"></li>`
        ).join('');
        $('#selectedItems').html(html);
    }

    async submitRequest() {
        if (this.selectedEquipment.length === 0) return alert('Select equipment');
        const groupData = {
            leaderName: $('#leaderName').val(),
            prn: $('#prn').val(),
            phone: $('#phone').val(),
            class: $('#class').val()
        };
        // TODO: Save/update group if needed
        const formData = new FormData();
        formData.append('action', 'submit_request');
        formData.append('equipment_list', JSON.stringify(this.selectedEquipment));
        formData.append('return_date', $('#returnDate').val());
        const res = await fetch('idea.php', {method: 'POST', body: formData});
        const data = await res.json();
        if (data.success) {
            this.showToast('Request submitted!');
            this.selectedEquipment = [];
            $('#requestModal').modal('hide');
            this.loadStatus();
        } else {
            alert(data.error);
        }
    }

    async loadStatus() {
        const res = await fetch('idea.php?action=requests_list');
        const requests = await res.json();
        const html = requests.map(r => {
            const statusClass = `status-${r.status.replace('_', '')}`;
            const equip = JSON.parse(r.equipment_list).map(e => e.id).join(', ');
            return `<tr>
                <td>${r.id}</td>
                <td>${equip}</td>
                <td>${r.return_date}</td>
                <td><span class="badge ${statusClass}">${r.status.replace('_', ' ')}</span></td>
                <td>${r.status === 'pending' ? '<button class="btn btn-sm btn-info">View</button>' : ''}</td>
            </tr>`;
        }).join('');
        $('#statusTable tbody, #mentorRequests tbody, #adminRequests tbody').html(html);
    }

    async loadAdminData() {
        this.loadStatus();
        const res = await fetch('idea.php?action=equipment_list');
        const eq = await res.json();
        const html = eq.map(e => `<tr>
            <td>${e.name}</td><td>${e.category}</td><td>${e.available_qty}/${e.total_qty}</td>
            <td><button class="btn btn-sm btn-warning">Edit</button> <button class="btn btn-sm btn-danger">Delete</button></td>
        </tr>`).join('');
        $('#adminEquipment tbody').html(html);
    }

    async handleReview(status) {
        const formData = new FormData();
        formData.append('action', this.currentRole === 'mentor' ? 'mentor_review' : 'admin_sanction');
        formData.append('request_id', $('#reviewId').val());
        formData.append('status', status);
        formData.append('comment', $('#reviewComment').val());
        const res = await fetch('idea.php', {method: 'POST', body: formData});
        await res.json();
        this.showToast('Updated!');
        $('#reviewModal').modal('hide');
        this.loadStatus();
    }

    async addEquipment() {
        const formData = new FormData();
        formData.append('action', 'manage_equipment');
        formData.append('type', 'add');
        formData.append('name', $('#equipName').val());
        formData.append('category', $('#equipCat').val());
        formData.append('total_qty', $('#equipTotal').val());
        formData.append('available_qty', $('#equipAvail').val());
        await fetch('idea.php', {method: 'POST', body: formData});
        this.showToast('Equipment added!');
        $('#equipModal').modal('hide');
        if (this.currentRole === 'admin') this.loadAdminData();
        else this.loadEquipment();
    }

    logout() {
        fetch('idea.php?action=logout');
        location.reload();
    }

    showToast(msg) {
        const toast = $(`<div class="toast bg-success text-white">${msg}</div>`);
        $('body').append(toast);
        const bsToast = new bootstrap.Toast(toast[0]);
        bsToast.show();
        toast.on('hidden.bs.toast', () => toast.remove());
    }

    validateGroup() {
        // Stub - integrate with DB group create/update
    }
}

const app = new IdeaLabApp();

function debounce(func, delay) {
    let timeout;
    return () => {
        clearTimeout(timeout);
        timeout = setTimeout(func, delay);
    };
}
