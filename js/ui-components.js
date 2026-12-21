/* ==========================================================================
   ui-components.js — Modals, Camera Capture (MediaDevices + Crop),
                      Violation Catalog Manager & Student Profile Drawer
   ========================================================================== */
(function (global) {
  'use strict';

  const STP = (global.STP = global.STP || {});
  let activeModalCleanup = null;

  function openModal({ title, iconName, bodyHtml, footerHtml = '', size = '' , onMount = null, onClose = null }) {
    const root = document.getElementById('modal-root');
    const dialog = document.getElementById('modal-dialog');
    if (!root || !dialog) return;

    if (activeModalCleanup) {
      activeModalCleanup();
      activeModalCleanup = null;
    }

    dialog.className = `modal-dialog ${size ? `modal-${size}` : ''}`;
    dialog.innerHTML = `
      <div class="modal-header">
        <h3>${iconName ? STP.icon(iconName) : ''}<span>${STP.esc(title)}</span></h3>
        <button class="icon-btn sm" data-close-modal-btn aria-label="إغلاق">${STP.icon('x')}</button>
      </div>
      <div class="modal-body">${bodyHtml}</div>
      ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
    `;

    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');

    const close = () => {
      if (onClose) onClose();
      root.classList.add('hidden');
      root.setAttribute('aria-hidden', 'true');
      document.removeEventListener('keydown', onKey);
      activeModalCleanup = null;
    };

    const onKey = (e) => {
      if (e.key === 'Escape' && document.getElementById('confirm-root').classList.contains('hidden')) {
        close();
      }
    };
    document.addEventListener('keydown', onKey);
    activeModalCleanup = () => {
      if (onClose) onClose();
      document.removeEventListener('keydown', onKey);
    };

    dialog.querySelectorAll('[data-close-modal-btn]').forEach((b) => b.addEventListener('click', close));
    root.querySelector('[data-close-modal]').onclick = close;

    if (onMount) onMount(dialog, close);
    return close;
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    if (activeModalCleanup) {
      activeModalCleanup();
      activeModalCleanup = null;
    }
    if (root) {
      root.classList.add('hidden');
      root.setAttribute('aria-hidden', 'true');
    }
  }

  // =========================================================================
  // Camera Capture & Circular Avatar Compression Modal
  // =========================================================================
  function openCameraModal(studentId, onPhotoSaved = null) {
    const st = studentId ? STP.store.state.students.find((s) => s.id === studentId) : null;
    let stream = null;
    let facingMode = 'user';
    let capturedDataUrl = st?.photo || '';
    let cameraActive = false;

    const stopStream = () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      cameraActive = false;
    };

    const compressToCircularAvatar = (sourceEl, srcW, srcH, mirror = false) => {
      const size = 256;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);

      const minSide = Math.min(srcW, srcH);
      const sx = (srcW - minSide) / 2;
      const sy = (srcH - minSide) / 2;

      ctx.save();
      if (mirror) {
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(sourceEl, sx, sy, minSide, minSide, 0, 0, size, size);
      ctx.restore();

      return canvas.toDataURL('image/jpeg', 0.8);
    };

    openModal({
      title: st ? `صورة الطالب: ${st.name}` : 'التقاط أو رفع صورة الطالب',
      iconName: 'camera',
      bodyHtml: `
        <div class="camera-stage" id="cam-stage">
          <video id="cam-video" autoplay playsinline muted class="hidden"></video>
          <img id="cam-preview" class="preview-img ${capturedDataUrl ? '' : 'hidden'}" src="${STP.esc(capturedDataUrl)}" alt="معاينة الصورة" />
          <div id="cam-placeholder" class="camera-placeholder ${capturedDataUrl ? 'hidden' : ''}">
            ${STP.icon('camera')}
            <span>اضغط "تشغيل الكاميرا" لالتقاط صورة مباشرة أو اختر صورة من الجهاز</span>
          </div>
          <div class="camera-circle-guide" id="cam-guide"></div>
        </div>
        <div id="cam-error" class="alert alert-warning hidden" style="margin-bottom:12px"></div>
        <div class="camera-controls">
          <button type="button" class="btn btn-primary btn-sm" id="cam-start-btn">${STP.icon('camera')}<span>تشغيل الكاميرا</span></button>
          <button type="button" class="btn btn-success btn-sm hidden" id="cam-snap-btn">${STP.icon('check')}<span>التقاط الصورة</span></button>
          <button type="button" class="btn btn-secondary btn-sm hidden" id="cam-flip-btn">${STP.icon('switchCamera')}<span>تبديل الكاميرا</span></button>
          <label class="btn btn-accent-soft btn-sm" style="cursor:pointer">
            ${STP.icon('upload')}<span>رفع من الجهاز</span>
            <input type="file" id="cam-file-input" accept="image/*" class="sr-only" />
          </label>
          <button type="button" class="btn btn-danger-soft btn-sm ${capturedDataUrl ? '' : 'hidden'}" id="cam-remove-btn">${STP.icon('trash')}<span>إزالة</span></button>
        </div>
        <p class="field-hint" style="text-align:center;margin:12px 0 0">
          يتم قص الصورة دائرياً وضغطها تلقائياً على جهازك (256×256 بكسل) للحفاظ على السرعة ومساحة التخزين.
        </p>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" data-close-modal-btn>إلغاء</button>
        <button type="button" class="btn btn-primary btn-sm" id="cam-save-btn">${STP.icon('check')}<span>حفظ الصورة</span></button>
      `,
      onClose: stopStream,
      onMount: (dialog, close) => {
        const video = dialog.querySelector('#cam-video');
        const preview = dialog.querySelector('#cam-preview');
        const placeholder = dialog.querySelector('#cam-placeholder');
        const errorBox = dialog.querySelector('#cam-error');
        const startBtn = dialog.querySelector('#cam-start-btn');
        const snapBtn = dialog.querySelector('#cam-snap-btn');
        const flipBtn = dialog.querySelector('#cam-flip-btn');
        const fileInput = dialog.querySelector('#cam-file-input');
        const removeBtn = dialog.querySelector('#cam-remove-btn');
        const saveBtn = dialog.querySelector('#cam-save-btn');

        const showError = (msg) => {
          errorBox.innerHTML = `${STP.icon('alertTriangle')}<div>${STP.esc(msg)}</div>`;
          errorBox.classList.remove('hidden');
        };

        const clearError = () => errorBox.classList.add('hidden');

        const startCamera = async () => {
          clearError();
          stopStream();
          if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
            showError('المتصفح الحالي لا يدعم الوصول إلى الكاميرا (أو الصفحة غير مفتوحة عبر HTTPS/localhost). يمكنك استخدام زر "رفع من الجهاز".');
            return;
          }
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: facingMode }, width: { ideal: 640 }, height: { ideal: 640 } },
              audio: false,
            });
            video.srcObject = stream;
            video.classList.toggle('mirror', facingMode === 'user');
            video.classList.remove('hidden');
            preview.classList.add('hidden');
            placeholder.classList.add('hidden');
            startBtn.classList.add('hidden');
            snapBtn.classList.remove('hidden');
            flipBtn.classList.remove('hidden');
            cameraActive = true;
          } catch (err) {
            const msg =
              err.name === 'NotAllowedError'
                ? 'تم رفض إذن الوصول إلى الكاميرا. اسمح بالوصول من إعدادات المتصفح أو استخدم خيار "رفع من الجهاز".'
                : err.name === 'NotFoundError'
                ? 'لم يتم العثور على كاميرا متصلة بهذا الجهاز. يمكنك رفع صورة من الجهاز مباشرة.'
                : 'تعذر تشغيل الكاميرا. جرّب استخدام زر "رفع من الجهاز".';
            showError(msg);
          }
        };

        startBtn.addEventListener('click', startCamera);

        flipBtn.addEventListener('click', () => {
          facingMode = facingMode === 'user' ? 'environment' : 'user';
          startCamera();
        });

        snapBtn.addEventListener('click', () => {
          if (!cameraActive || !video.videoWidth) return;
          capturedDataUrl = compressToCircularAvatar(video, video.videoWidth, video.videoHeight, facingMode === 'user');
          stopStream();
          video.classList.add('hidden');
          preview.src = capturedDataUrl;
          preview.classList.remove('hidden');
          placeholder.classList.add('hidden');
          snapBtn.classList.add('hidden');
          flipBtn.classList.add('hidden');
          startBtn.classList.remove('hidden');
          startBtn.querySelector('span').textContent = 'إعادة الالتقاط';
          removeBtn.classList.remove('hidden');
          STP.toast('تم التقاط الصورة وضغطها بنجاح.', 'info', 2000);
        });

        fileInput.addEventListener('change', (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          clearError();
          const reader = new FileReader();
          reader.onload = () => {
            const img = new Image();
            img.onload = () => {
              capturedDataUrl = compressToCircularAvatar(img, img.width, img.height, false);
              stopStream();
              video.classList.add('hidden');
              preview.src = capturedDataUrl;
              preview.classList.remove('hidden');
              placeholder.classList.add('hidden');
              snapBtn.classList.add('hidden');
              flipBtn.classList.add('hidden');
              startBtn.classList.remove('hidden');
              removeBtn.classList.remove('hidden');
            };
            img.onerror = () => showError('تعذر قراءة ملف الصورة المحدد.');
            img.src = reader.result;
          };
          reader.readAsDataURL(file);
        });

        removeBtn.addEventListener('click', () => {
          capturedDataUrl = '';
          preview.src = '';
          preview.classList.add('hidden');
          placeholder.classList.remove('hidden');
          removeBtn.classList.add('hidden');
        });

        saveBtn.addEventListener('click', () => {
          stopStream();
          if (onPhotoSaved) {
            onPhotoSaved(capturedDataUrl);
          } else if (st) {
            STP.store.updateStudent(st.id, { photo: capturedDataUrl });
            STP.toast(capturedDataUrl ? 'تم تحديث صورة الطالب.' : 'تمت إزالة صورة الطالب.', 'success');
          }
          close();
        });
      },
    });
  }

  // =========================================================================
  // Add / Edit Student Modal
  // =========================================================================
  function openStudentModal(studentId = null) {
    const existing = studentId ? STP.store.state.students.find((s) => s.id === studentId) : null;
    const classes = STP.store.getClasses();
    let tempPhoto = existing?.photo || '';

    const updatePreviewHtml = () =>
      tempPhoto
        ? `<img src="${STP.esc(tempPhoto)}" alt="صورة" style="width:100%;height:100%;object-fit:cover" />`
        : `<span>${STP.esc(STP.initials(existing?.name || 'طالب'))}</span>`;

    openModal({
      title: existing ? 'تعديل بيانات الطالب' : 'إضافة طالب جديد',
      iconName: existing ? 'edit' : 'userPlus',
      bodyHtml: `
        <form id="student-form" class="form-grid" novalidate>
          <div class="full" style="display:flex;align-items:center;gap:14px;padding:10px 12px;border-radius:14px;background:var(--surface-hover);border:1px solid var(--border)">
            <div class="avatar avatar-lg" id="st-modal-avatar" style="background:${STP.avatarBg(existing?.id || 'new')}">${updatePreviewHtml()}</div>
            <div style="flex:1">
              <strong style="display:block;font-size:0.88rem">صورة الطالب الشخصية</strong>
              <span class="field-hint">التقاط بالكاميرا أو رفع صورة من الجهاز</span>
              <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
                <button type="button" class="btn btn-soft btn-xs" id="st-photo-btn">${STP.icon('camera')}<span>التقاط / رفع صورة</span></button>
                <button type="button" class="btn btn-danger-soft btn-xs ${tempPhoto ? '' : 'hidden'}" id="st-photo-clear">${STP.icon('trash')}<span>إزالة</span></button>
              </div>
            </div>
          </div>

          <div class="field full">
            <label class="field-label" for="st-name">اسم الطالب الكامل *</label>
            <input id="st-name" class="input" type="text" required value="${STP.esc(existing?.name || '')}" placeholder="مثال: أحمد خالد المنصور" />
            <span class="field-error hidden" id="st-name-err">يرجى إدخال اسم الطالب.</span>
          </div>

          <div class="field">
            <label class="field-label" for="st-class">الصف / الشعبة *</label>
            <input id="st-class" class="input" type="text" list="st-classes-list" required value="${STP.esc(existing?.className || (STP.store.ui.selectedClass !== 'ALL' ? STP.store.ui.selectedClass : ''))}" placeholder="مثال: 7-1" />
            <datalist id="st-classes-list">${classes.map((c) => `<option value="${STP.esc(c)}"></option>`).join('')}</datalist>
            <span class="field-error hidden" id="st-class-err">يرجى إدخال الصف أو الشعبة.</span>
          </div>

          <div class="field">
            <label class="field-label" for="st-dob">تاريخ الميلاد</label>
            <input id="st-dob" class="input" type="date" value="${STP.esc(existing?.dob || '')}" />
            <span class="field-hint" id="st-age-hint"></span>
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" data-close-modal-btn>إلغاء</button>
        <button type="button" class="btn btn-primary btn-sm" id="st-save-btn">${STP.icon('check')}<span>${existing ? 'حفظ التعديلات' : 'إضافة الطالب'}</span></button>
      `,
      onMount: (dialog, close) => {
        const dobInput = dialog.querySelector('#st-dob');
        const ageHint = dialog.querySelector('#st-age-hint');
        const avatarEl = dialog.querySelector('#st-modal-avatar');
        const clearBtn = dialog.querySelector('#st-photo-clear');

        const refreshAge = () => {
          const age = STP.calcAge(dobInput.value);
          ageHint.textContent = age !== null ? `العمر المحسوب تلقائياً: ${age} سنة` : 'اختياري (يُستخدم لحساب العمر تلقائياً)';
        };
        refreshAge();
        dobInput.addEventListener('input', refreshAge);

        dialog.querySelector('#st-photo-btn').addEventListener('click', () => {
          // Save draft form fields so reopening student modal keeps values
          const draftName = dialog.querySelector('#st-name').value;
          const draftClass = dialog.querySelector('#st-class').value;
          const draftDob = dialog.querySelector('#st-dob').value;
          openCameraModal(existing?.id || null, (newPhoto) => {
            tempPhoto = newPhoto;
            openStudentModalWithDraft(existing, { name: draftName, className: draftClass, dob: draftDob, photo: tempPhoto });
          });
        });

        clearBtn.addEventListener('click', () => {
          tempPhoto = '';
          avatarEl.innerHTML = updatePreviewHtml();
          clearBtn.classList.add('hidden');
        });

        dialog.querySelector('#st-save-btn').addEventListener('click', () => {
          const name = dialog.querySelector('#st-name').value.trim();
          const className = dialog.querySelector('#st-class').value.trim();
          const dob = dialog.querySelector('#st-dob').value;
          let valid = true;

          dialog.querySelector('#st-name-err').classList.toggle('hidden', Boolean(name));
          if (!name) valid = false;
          dialog.querySelector('#st-class-err').classList.toggle('hidden', Boolean(className));
          if (!className) valid = false;
          if (!valid) return;

          if (existing) {
            STP.store.updateStudent(existing.id, { name, className, dob, photo: tempPhoto });
            STP.toast('تم تحديث بيانات الطالب بنجاح.', 'success');
          } else {
            STP.store.addStudent({ name, className, dob, photo: tempPhoto });
            STP.toast('تمت إضافة الطالب بنجاح.', 'success');
          }
          close();
        });
      },
    });
  }

  function openStudentModalWithDraft(existing, draft) {
    const classes = STP.store.getClasses();
    let tempPhoto = draft.photo || '';
    openModal({
      title: existing ? 'تعديل بيانات الطالب' : 'إضافة طالب جديد',
      iconName: existing ? 'edit' : 'userPlus',
      bodyHtml: `
        <form id="student-form" class="form-grid" novalidate>
          <div class="full" style="display:flex;align-items:center;gap:14px;padding:10px 12px;border-radius:14px;background:var(--surface-hover);border:1px solid var(--border)">
            <div class="avatar avatar-lg" style="background:${STP.avatarBg(existing?.id || 'new')}">
              ${tempPhoto ? `<img src="${STP.esc(tempPhoto)}" alt="صورة" style="width:100%;height:100%;object-fit:cover" />` : `<span>${STP.esc(STP.initials(draft.name || 'طالب'))}</span>`}
            </div>
            <div style="flex:1">
              <strong style="display:block;font-size:0.88rem">صورة الطالب الشخصية</strong>
              <span class="field-hint">${tempPhoto ? 'جاهزة للحفظ' : 'بدون صورة'}</span>
              <div style="display:flex;gap:8px;margin-top:8px">
                <button type="button" class="btn btn-soft btn-xs" id="st-photo-btn2">${STP.icon('camera')}<span>تغيير الصورة</span></button>
              </div>
            </div>
          </div>
          <div class="field full">
            <label class="field-label" for="st-name2">اسم الطالب الكامل *</label>
            <input id="st-name2" class="input" type="text" required value="${STP.esc(draft.name)}" />
          </div>
          <div class="field">
            <label class="field-label" for="st-class2">الصف / الشعبة *</label>
            <input id="st-class2" class="input" type="text" list="st-classes-list2" required value="${STP.esc(draft.className)}" />
            <datalist id="st-classes-list2">${classes.map((c) => `<option value="${STP.esc(c)}"></option>`).join('')}</datalist>
          </div>
          <div class="field">
            <label class="field-label" for="st-dob2">تاريخ الميلاد</label>
            <input id="st-dob2" class="input" type="date" value="${STP.esc(draft.dob)}" />
          </div>
        </form>
      `,
      footerHtml: `
        <button type="button" class="btn btn-secondary btn-sm" data-close-modal-btn>إلغاء</button>
        <button type="button" class="btn btn-primary btn-sm" id="st-save-btn2">${STP.icon('check')}<span>${existing ? 'حفظ التعديلات' : 'إضافة الطالب'}</span></button>
      `,
      onMount: (dialog, close) => {
        dialog.querySelector('#st-photo-btn2').addEventListener('click', () => {
          const dn = dialog.querySelector('#st-name2').value;
          const dc = dialog.querySelector('#st-class2').value;
          const dd = dialog.querySelector('#st-dob2').value;
          openCameraModal(existing?.id || null, (p) => openStudentModalWithDraft(existing, { name: dn, className: dc, dob: dd, photo: p }));
        });
        dialog.querySelector('#st-save-btn2').addEventListener('click', () => {
          const name = dialog.querySelector('#st-name2').value.trim();
          const className = dialog.querySelector('#st-class2').value.trim();
          const dob = dialog.querySelector('#st-dob2').value;
          if (!name || !className) {
            STP.toast('يرجى إدخال اسم الطالب والصف.', 'warning');
            return;
          }
          if (existing) {
            STP.store.updateStudent(existing.id, { name, className, dob, photo: tempPhoto });
            STP.toast('تم تحديث بيانات الطالب وصورته.', 'success');
          } else {
            STP.store.addStudent({ name, className, dob, photo: tempPhoto });
            STP.toast('تمت إضافة الطالب وصورته.', 'success');
          }
          close();
        });
      },
    });
  }

  // =========================================================================
  // Editable Behavior Catalog Manager ("إدارة المخالفات والملاحظات")
  // =========================================================================
  function openCatalogModal() {
    let activeTab = 'negative';

    const renderBody = (dialog) => {
      const items = STP.store.state.behaviorCatalog.filter((c) => c.type === activeTab);
      const container = dialog.querySelector('#catalog-modal-body');
      container.innerHTML = `
        <div class="segment-control" style="margin-bottom:14px">
          <button type="button" class="segment-btn ${activeTab === 'negative' ? 'active-neg' : ''}" data-cat-tab="negative">
            ${STP.icon('shieldAlert')}<span>المخالفات والتنبيهات</span>
          </button>
          <button type="button" class="segment-btn ${activeTab === 'positive' ? 'active-pos' : ''}" data-cat-tab="positive">
            ${STP.icon('star')}<span>الملاحظات الإيجابية</span>
          </button>
        </div>

        <form id="cat-add-form" style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap">
          <input id="cat-new-label" class="input input-sm" style="flex:1;min-width:180px" placeholder="${activeTab === 'positive' ? 'أضف عبارة تعزيز جديدة...' : 'أضف تصنيف مخالفة جديد...'}" required />
          <input id="cat-new-weight" class="input input-sm" type="number" min="1" max="20" value="2" style="width:74px;text-align:center" title="وزن النقاط" />
          <button type="submit" class="btn btn-primary btn-sm">${STP.icon('plus')}<span>إضافة</span></button>
        </form>

        <div class="catalog-list">
          ${items.length === 0 ? `<p class="field-hint" style="text-align:center;padding:18px 0">لا توجد عناصر في هذا القسم بعد.</p>` : ''}
          ${items
            .map(
              (item) => `
            <div class="catalog-row" data-cat-id="${STP.esc(item.id)}">
              <div class="catalog-row-info" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                <input class="input input-sm cat-edit-label" value="${STP.esc(item.label)}" style="flex:1;min-width:150px" />
                <div style="display:flex;align-items:center;gap:4px">
                  <span class="field-hint">الوزن:</span>
                  <input class="input input-sm cat-edit-weight" type="number" min="1" max="20" value="${STP.esc(item.weight)}" style="width:60px;text-align:center" />
                </div>
              </div>
              <div style="display:flex;gap:4px">
                <button type="button" class="icon-btn sm bordered cat-save-btn" title="حفظ التعديل">${STP.icon('check')}</button>
                <button type="button" class="icon-btn sm bordered danger cat-del-btn" title="حذف من الدليل">${STP.icon('trash')}</button>
              </div>
            </div>`
            )
            .join('')}
        </div>

        <div class="alert alert-info" style="margin-top:14px">
          ${STP.icon('info')}
          <div>تعديل أو حذف أي تصنيف هنا لا يؤثر على السجلات التاريخية المسجلة مسبقاً للطلاب، إذ يحتفظ كل سجل بنسخته الأصلية.</div>
        </div>
      `;

      container.querySelectorAll('[data-cat-tab]').forEach((btn) =>
        btn.addEventListener('click', () => {
          activeTab = btn.dataset.catTab;
          renderBody(dialog);
        })
      );

      container.querySelector('#cat-add-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const label = container.querySelector('#cat-new-label').value.trim();
        const weight = parseInt(container.querySelector('#cat-new-weight').value, 10) || 1;
        if (!label) return;
        STP.store.addCatalogItem({ label, type: activeTab, weight });
        STP.toast('تمت إضافة التصنيف إلى الدليل.', 'success');
        renderBody(dialog);
      });

      container.querySelectorAll('.cat-save-btn').forEach((btn) =>
        btn.addEventListener('click', () => {
          const row = btn.closest('.catalog-row');
          const id = row.dataset.catId;
          const label = row.querySelector('.cat-edit-label').value.trim();
          const weight = parseInt(row.querySelector('.cat-edit-weight').value, 10) || 1;
          if (!label) return;
          STP.store.updateCatalogItem(id, { label, weight });
          STP.toast('تم تحديث التصنيف.', 'success');
        })
      );

      container.querySelectorAll('.cat-del-btn').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const row = btn.closest('.catalog-row');
          const id = row.dataset.catId;
          const label = row.querySelector('.cat-edit-label').value;
          const ok = await STP.confirmDialog({
            title: 'حذف من دليل المخالفات',
            message: `هل تريد حذف "${label}" من القائمة؟ ستظل الملاحظات المسجلة مسبقاً للطلاب محفوظة في التاريخ.`,
            confirmText: 'حذف التصنيف',
            danger: true,
          });
          if (!ok) return;
          STP.store.deleteCatalogItem(id);
          STP.toast('تم حذف التصنيف مع الاحتفاظ بالسجلات التاريخية.', 'info');
          renderBody(dialog);
        })
      );
    };

    openModal({
      title: 'إدارة المخالفات والملاحظات',
      iconName: 'sliders',
      size: 'lg',
      bodyHtml: `<div id="catalog-modal-body"></div>`,
      footerHtml: `<button type="button" class="btn btn-primary btn-sm" data-close-modal-btn>تم</button>`,
      onMount: (dialog) => renderBody(dialog),
    });
  }

  // =========================================================================
  // Slide-over Student Profile Drawer
  // =========================================================================
  function openProfileDrawer(studentId, tab = null) {
    STP.store.ui.drawerStudentId = studentId;
    if (tab) STP.store.ui.drawerTab = tab;
    renderProfileDrawer();
  }

  function closeProfileDrawer() {
    STP.store.ui.drawerStudentId = null;
    const root = document.getElementById('profile-drawer-root');
    if (root) {
      root.classList.add('hidden');
      root.setAttribute('aria-hidden', 'true');
    }
  }

  function renderProfileDrawer() {
    const root = document.getElementById('profile-drawer-root');
    const content = document.getElementById('profile-drawer-content');
    const studentId = STP.store.ui.drawerStudentId;
    if (!root || !content) return;

    const st = studentId ? STP.store.state.students.find((s) => s.id === studentId) : null;
    if (!st) {
      root.classList.add('hidden');
      root.setAttribute('aria-hidden', 'true');
      return;
    }

    const tab = STP.store.ui.drawerTab || 'grades';
    const age = STP.calcAge(st.dob);
    const att = STP.store.getAttendanceSummary(st.id);
    const gr = STP.store.getGradeSummary(st.id);
    const bh = STP.store.getBehaviorSummary(st.id);

    let tabHtml = '';
    if (tab === 'grades') {
      const renderGroupCard = (g, title, cls) => `
        <div class="card" style="margin-bottom:12px">
          <div class="card-header" style="padding:12px 15px">
            <h3 style="font-size:0.9rem;color:var(--${cls})">${STP.esc(title)}</h3>
            <span class="badge ${cls === 'group-a' ? 'badge-teal' : 'badge-blue'} tabular">${STP.formatNum(g.sum)} / ${STP.formatNum(g.max)}</span>
          </div>
          <div class="card-body" style="padding:10px 15px">
            ${g.items.length === 0 ? `<p class="field-hint">لا توجد بنود تقييم.</p>` : g.items.map((it) => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);font-size:0.85rem">
                <span>${STP.esc(it.name)}</span>
                <strong class="tabular">${it.score !== null ? STP.formatNum(it.score) : '—'} <span style="color:var(--text-muted);font-weight:400">/ ${STP.formatNum(it.maxScore)}</span></strong>
              </div>`).join('')}
          </div>
        </div>`;

      tabHtml = `
        <div class="stats-grid" style="grid-template-columns:1fr 1fr;margin-bottom:14px">
          <div class="stat-card" style="padding:12px">
            <div class="stat-info">
              <div class="stat-value" style="font-size:1.3rem">${STP.formatNum(gr.total)} <span style="font-size:0.8rem;color:var(--text-muted)">/ ${STP.formatNum(gr.maxTotal)}</span></div>
              <div class="stat-label">المجموع الكلي</div>
            </div>
          </div>
          <div class="stat-card" style="padding:12px">
            <div class="stat-info">
              <div class="stat-value" style="font-size:1.3rem">${gr.pct !== null ? `${gr.pct}%` : '—'}</div>
              <div class="stat-label"><span class="badge ${gr.status.cls}">${STP.esc(gr.status.label)}</span></div>
            </div>
          </div>
        </div>
        ${renderGroupCard(gr.continuous, STP.store.state.gradingSchema.groups.continuous.title, 'group-a')}
        ${renderGroupCard(gr.external, STP.store.state.gradingSchema.groups.external.title, 'group-b')}
      `;
    } else if (tab === 'attendance') {
      tabHtml = `
        <div class="stats-grid" style="grid-template-columns:repeat(4,1fr);gap:8px;margin-bottom:12px">
          <div class="mini-metric card" style="padding:10px"><strong style="color:var(--success)">${att.present}</strong><span>حاضر</span></div>
          <div class="mini-metric card" style="padding:10px"><strong style="color:var(--danger)">${att.absent}</strong><span>غائب</span></div>
          <div class="mini-metric card" style="padding:10px"><strong style="color:var(--accent)">${att.excused}</strong><span>بعذر</span></div>
          <div class="mini-metric card" style="padding:10px"><strong style="color:var(--warning)">${att.late}</strong><span>متأخر</span></div>
        </div>
        <div class="card" style="padding:12px 15px;margin-bottom:12px">
          <div style="display:flex;justify-content:space-between;font-size:0.84rem;margin-bottom:6px">
            <strong>نسبة الحضور</strong>
            <strong class="tabular">${att.rate !== null ? `${att.rate}%` : '—'}</strong>
          </div>
          <div class="progress-bar"><div class="progress-fill" style="width:${att.rate || 0}%"></div></div>
        </div>
        <div class="card">
          <div class="card-header" style="padding:12px 15px"><h3 style="font-size:0.9rem">سجل الأيام</h3></div>
          <div class="card-body" style="padding:8px 15px">
            ${att.history.length === 0 ? `<p class="field-hint" style="text-align:center;padding:12px 0">لا توجد سجلات حضور لهذا الطالب بعد.</p>` : att.history.map((h) => {
              const m = STP.ATTENDANCE_META[h.status] || STP.ATTENDANCE_META.present;
              return `<div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid var(--border);font-size:0.85rem">
                <span>${STP.esc(STP.formatArabicDate(h.date))}</span>
                <span class="badge ${m.cls}">${STP.esc(m.label)}</span>
              </div>`;
            }).join('')}
          </div>
        </div>
      `;
    } else {
      tabHtml = `
        <div class="stats-grid" style="grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px">
          <div class="mini-metric card" style="padding:10px"><strong style="color:var(--success)">+${bh.posPts}</strong><span>إيجابي (${bh.posCount})</span></div>
          <div class="mini-metric card" style="padding:10px"><strong style="color:var(--danger)">-${bh.negPts}</strong><span>سلبي (${bh.negCount})</span></div>
          <div class="mini-metric card" style="padding:10px"><strong>${bh.netPts >= 0 ? `+${bh.netPts}` : bh.netPts}</strong><span>صافي النقاط</span></div>
        </div>
        <button type="button" class="btn btn-soft btn-sm" id="drawer-add-note-btn" style="width:100%;margin-bottom:12px">
          ${STP.icon('plus')}<span>تسجيل ملاحظة سلوكية جديدة</span>
        </button>
        <div class="timeline">
          ${bh.logs.length === 0 ? `<p class="field-hint" style="text-align:center;padding:18px 0">لا توجد ملاحظات مسجلة بعد.</p>` : bh.logs.map((l) => `
            <div class="timeline-item ${l.type}">
              <div class="timeline-icon ${l.type}">${STP.icon(l.type === 'positive' ? 'star' : 'shieldAlert')}</div>
              <div class="timeline-body">
                <div class="timeline-title-row">
                  <span class="timeline-title">${STP.esc(l.label)}</span>
                  <span class="badge ${l.type === 'positive' ? 'badge-green' : 'badge-red'}">${l.type === 'positive' ? `+${l.weight}` : `-${l.weight}`}</span>
                </div>
                ${l.note ? `<p class="timeline-note">${STP.esc(l.note)}</p>` : ''}
                <div class="timeline-meta">
                  <span>${STP.esc(STP.formatArabicDateTime(l.timestamp))}</span>
                  <button type="button" class="btn-ghost" data-del-log="${STP.esc(l.id)}" style="color:var(--danger);font-size:0.74rem">حذف</button>
                </div>
              </div>
            </div>`).join('')}
        </div>
      `;
    }

    content.innerHTML = `
      <div class="drawer-hero">
        <div class="drawer-hero-top">
          <div class="drawer-profile-row">
            ${STP.renderAvatar(st, 'xl', true)}
            <div class="drawer-profile-info">
              <h3 id="drawer-student-name">${STP.esc(st.name)}</h3>
              <div class="drawer-profile-meta">
                <span class="badge badge-teal">الصف ${STP.esc(st.className)}</span>
                ${age !== null ? `<span class="badge badge-slate">${age} سنة</span>` : ''}
                ${st.dob ? `<span class="field-hint">${STP.esc(STP.formatArabicDate(st.dob))}</span>` : ''}
              </div>
            </div>
          </div>
          <button type="button" class="icon-btn bordered sm" data-close-drawer-btn aria-label="إغلاق">${STP.icon('x')}</button>
        </div>

        <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
          <button type="button" class="btn btn-secondary btn-xs" id="drawer-edit-btn">${STP.icon('edit')}<span>تعديل</span></button>
          <button type="button" class="btn btn-soft btn-xs" id="drawer-cam-btn">${STP.icon('camera')}<span>الصورة</span></button>
          <button type="button" class="btn btn-danger-soft btn-xs" id="drawer-del-btn" style="margin-inline-start:auto">${STP.icon('trash')}<span>حذف</span></button>
        </div>

        <div class="drawer-tabs">
          <button type="button" class="drawer-tab ${tab === 'grades' ? 'active' : ''}" data-dtab="grades">الدرجات (${gr.pct !== null ? `${gr.pct}%` : '—'})</button>
          <button type="button" class="drawer-tab ${tab === 'attendance' ? 'active' : ''}" data-dtab="attendance">الحضور (${att.rate !== null ? `${att.rate}%` : '—'})</button>
          <button type="button" class="drawer-tab ${tab === 'behavior' ? 'active' : ''}" data-dtab="behavior">السلوك (${bh.logs.length})</button>
        </div>
      </div>
      <div class="drawer-content">${tabHtml}</div>
    `;

    root.classList.remove('hidden');
    root.setAttribute('aria-hidden', 'false');

    content.querySelectorAll('[data-close-drawer-btn]').forEach((b) => b.addEventListener('click', closeProfileDrawer));
    root.querySelector('[data-close-drawer]').onclick = closeProfileDrawer;

    content.querySelectorAll('[data-dtab]').forEach((b) =>
      b.addEventListener('click', () => {
        STP.store.ui.drawerTab = b.dataset.dtab;
        renderProfileDrawer();
      })
    );

    content.querySelectorAll('[data-action="capture-photo"]').forEach((el) =>
      el.addEventListener('click', () => openCameraModal(st.id))
    );

    content.querySelector('#drawer-cam-btn')?.addEventListener('click', () => openCameraModal(st.id));
    content.querySelector('#drawer-edit-btn')?.addEventListener('click', () => openStudentModal(st.id));
    content.querySelector('#drawer-del-btn')?.addEventListener('click', async () => {
      const ok = await STP.confirmDialog({
        title: 'حذف الطالب نهائياً',
        message: `هل تريد حذف الطالب "${st.name}" وجميع درجاته وسجلات حضوره وسلوكه؟ لا يمكن التراجع عن هذا الإجراء.`,
        confirmText: 'نعم، حذف الطالب',
        danger: true,
      });
      if (!ok) return;
      STP.store.deleteStudent(st.id);
      STP.toast('تم حذف الطالب.', 'info');
      closeProfileDrawer();
    });

    content.querySelector('#drawer-add-note-btn')?.addEventListener('click', () => {
      closeProfileDrawer();
      STP.store.ui.behaviorFilterStudentId = st.id;
      STP.navigate('behavior');
    });

    content.querySelectorAll('[data-del-log]').forEach((b) =>
      b.addEventListener('click', async () => {
        const ok = await STP.confirmDialog({
          title: 'حذف الملاحظة',
          message: 'هل تريد حذف هذه الملاحظة السلوكية من سجل الطالب؟',
          confirmText: 'حذف',
          danger: true,
        });
        if (!ok) return;
        STP.store.deleteBehaviorLog(b.dataset.delLog);
        STP.toast('تم حذف الملاحظة.', 'info');
        renderProfileDrawer();
      })
    );
  }

  STP.ui = {
    openModal,
    closeModal,
    openCameraModal,
    openStudentModal,
    openCatalogModal,
    openProfileDrawer,
    closeProfileDrawer,
    renderProfileDrawer,
  };
})(window);
